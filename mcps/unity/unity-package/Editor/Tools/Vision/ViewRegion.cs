using Newtonsoft.Json.Linq;
using UnityEngine;

namespace UnityMcp.Editor.Tools.Vision
{
    /// <summary>
    /// The optional 'region' and 'zoom' of a view tool: render the whole frame 'zoom' times
    /// larger, then crop, so the part asked for has real detail instead of enlarged pixels.
    /// </summary>
    internal sealed class ViewRegion
    {
        public const int MaxRender = 4096;

        public RectInt? Region { get; private set; }
        public int Zoom { get; private set; } = 1;
        public int RenderWidth { get; private set; }
        public int RenderHeight { get; private set; }

        /// <summary>The region in the pixels of the zoomed render.</summary>
        public RectInt ScaledRegion => Region == null
            ? new RectInt(0, 0, RenderWidth, RenderHeight)
            : new RectInt(Region.Value.x * Zoom, Region.Value.y * Zoom, Region.Value.width * Zoom, Region.Value.height * Zoom);

        public static ViewRegion Parse(JObject @params, int width, int height)
        {
            var r = new ViewRegion { RenderWidth = width, RenderHeight = height };
            if (!(@params["region"] is JArray arr) || arr.Count == 0) return r;
            if (arr.Count != 4)
                throw new ToolException("InvalidInput", "region must be [x, y, w, h].");

            int x = arr[0].Value<int>(), y = arr[1].Value<int>(), w = arr[2].Value<int>(), h = arr[3].Value<int>();
            if (w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > width || y + h > height)
                throw new ToolException("InvalidInput",
                    $"region [{x}, {y}, {w}, {h}] must lie inside the {width}x{height} frame, top-left origin.");

            int zoom = Mathf.Clamp(@params["zoom"]?.Value<int>() ?? 2, 1, 4);
            // The zoomed render must stay within the texture size limit.
            zoom = Mathf.Max(1, Mathf.Min(zoom, Mathf.Min(MaxRender / width, MaxRender / height)));
            r.Region = new RectInt(x, y, w, h);
            r.Zoom = zoom;
            r.RenderWidth = width * zoom;
            r.RenderHeight = height * zoom;
            return r;
        }
    }
}
