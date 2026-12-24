using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.UI;
using UnityMcp.Editor.Tools.GameObjects;

namespace UnityMcp.Editor.Tools.Vision
{
    /// <summary>
    /// Numbered screen rectangles of what a camera sees: renderers and UI graphics on
    /// Screen Space - Camera or World Space canvases (Overlay canvases never reach a camera
    /// render). Rects are in output pixels with a top-left origin, for a frame of the given
    /// size. Order is scene order, depth first, so view_game marks and screen_rects agree.
    /// </summary>
    internal static class ScreenRects
    {
        internal sealed class Item
        {
            public int N;
            public GameObject Go;
            public string Kind;
            public RectInt Rect;
        }

        public const int DefaultMax = 60;
        public const int DefaultMinPx = 12;
        // A rect covering most of the frame (floor, sky dome, full-screen panel) only hides the rest.
        private const float MaxFrameShare = 0.6f;

        public static List<Item> Collect(Camera camera, int width, int height, int max = DefaultMax, int minPx = DefaultMinPx)
        {
            var found = new List<Item>();
            var seen = new HashSet<string>();
            var corners = new Vector3[8];
            // The camera's own aspect follows the Game View; project with the output's aspect instead,
            // without touching the camera (setting Camera.aspect would pin it from then on).
            float aspect = (float)width / height;
            var proj = camera.orthographic
                ? Matrix4x4.Ortho(-camera.orthographicSize * aspect, camera.orthographicSize * aspect,
                    -camera.orthographicSize, camera.orthographicSize, camera.nearClipPlane, camera.farClipPlane)
                : Matrix4x4.Perspective(camera.fieldOfView, aspect, camera.nearClipPlane, camera.farClipPlane);
            var view = camera.worldToCameraMatrix;
            var viewProj = proj * view;

            for (int s = 0; s < SceneManager.sceneCount; s++)
            {
                var scene = SceneManager.GetSceneAt(s);
                if (!scene.isLoaded) continue;
                foreach (var root in scene.GetRootGameObjects())
                {
                    foreach (var r in root.GetComponentsInChildren<Renderer>(false))
                    {
                        if (!r.enabled || (camera.cullingMask & (1 << r.gameObject.layer)) == 0) continue;
                        var b = r.bounds;
                        int i = 0;
                        for (int x = -1; x <= 1; x += 2)
                        for (int y = -1; y <= 1; y += 2)
                        for (int z = -1; z <= 1; z += 2)
                            corners[i++] = b.center + Vector3.Scale(b.extents, new Vector3(x, y, z));
                        Add(found, seen, view, viewProj, r.gameObject, "renderer", corners, 8, width, height, minPx);
                    }
                    foreach (var g in root.GetComponentsInChildren<Graphic>(false))
                    {
                        if (!g.enabled || g.canvas == null || g.canvas.renderMode == RenderMode.ScreenSpaceOverlay) continue;
                        g.rectTransform.GetWorldCorners(corners);
                        Add(found, seen, view, viewProj, g.gameObject, "ui", corners, 4, width, height, minPx);
                    }
                }
            }

            var kept = found.Count > max ? found.GetRange(0, max) : found;
            for (int k = 0; k < kept.Count; k++) kept[k].N = k + 1;
            return kept;
        }

        private static void Add(List<Item> found, HashSet<string> seen, Matrix4x4 view, Matrix4x4 viewProj, GameObject go, string kind,
            Vector3[] world, int count, int width, int height, int minPx)
        {
            float minX = float.MaxValue, minY = float.MaxValue, maxX = float.MinValue, maxY = float.MinValue;
            bool inFront = false;
            for (int i = 0; i < count; i++)
            {
                // Camera space looks down -z; a point at or behind the camera has no place on screen.
                if (view.MultiplyPoint(world[i]).z >= 0f) continue;
                var clip = viewProj * new Vector4(world[i].x, world[i].y, world[i].z, 1f);
                if (clip.w <= 0f) continue;
                var v = new Vector2(clip.x / clip.w * 0.5f + 0.5f, clip.y / clip.w * 0.5f + 0.5f);
                inFront = true;
                minX = Mathf.Min(minX, v.x); maxX = Mathf.Max(maxX, v.x);
                minY = Mathf.Min(minY, v.y); maxY = Mathf.Max(maxY, v.y);
            }
            if (!inFront) return;

            // Viewport y points up; output pixels count from the top.
            int x0 = Mathf.Clamp(Mathf.RoundToInt(minX * width), 0, width);
            int x1 = Mathf.Clamp(Mathf.RoundToInt(maxX * width), 0, width);
            int y0 = Mathf.Clamp(Mathf.RoundToInt((1f - maxY) * height), 0, height);
            int y1 = Mathf.Clamp(Mathf.RoundToInt((1f - minY) * height), 0, height);
            int w = x1 - x0, h = y1 - y0;
            if (w < minPx || h < minPx) return;
            if (w * h > MaxFrameShare * width * height) return;

            string key = $"{x0},{y0},{w},{h}";
            if (!seen.Add(key)) return;
            found.Add(new Item { Go = go, Kind = kind, Rect = new RectInt(x0, y0, w, h) });
        }

        public static JArray ToJson(List<Item> items, RectInt? region, int zoom)
        {
            var arr = new JArray();
            foreach (var it in items)
            {
                var r = Shift(it.Rect, region, zoom);
                if (r.width <= 0 || r.height <= 0) continue;
                arr.Add(new JObject
                {
                    ["n"] = it.N,
                    ["name"] = it.Go.name,
                    ["path"] = GameObjectPaths.HierarchyPath(it.Go),
                    ["instanceId"] = it.Go.GetInstanceID(),
                    ["kind"] = it.Kind,
                    ["x"] = r.x, ["y"] = r.y, ["w"] = r.width, ["h"] = r.height,
                });
            }
            return arr;
        }

        /// <summary>A full-frame rect moved into a cropped and zoomed image; empty when it falls outside.</summary>
        public static RectInt Shift(RectInt r, RectInt? region, int zoom)
        {
            if (region == null) return r;
            var g = region.Value;
            int x0 = Mathf.Max(r.xMin, g.xMin), y0 = Mathf.Max(r.yMin, g.yMin);
            int x1 = Mathf.Min(r.xMax, g.xMax), y1 = Mathf.Min(r.yMax, g.yMax);
            if (x1 <= x0 || y1 <= y0) return new RectInt(0, 0, 0, 0);
            return new RectInt((x0 - g.x) * zoom, (y0 - g.y) * zoom, (x1 - x0) * zoom, (y1 - y0) * zoom);
        }
    }
}
