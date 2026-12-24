using Newtonsoft.Json.Linq;
using NUnit.Framework;
using UnityEngine;
using UnityMcp.Editor.Tools;
using UnityMcp.Editor.Tools.Vision;

namespace UnityMcp.Editor.Tests
{
    /// <summary>
    /// view_game region/zoom/marks: region parsing, rects moved into a cropped image, crop
    /// orientation (top-left origin on bottom-up textures), and the projected box of a cube.
    /// </summary>
    [TestFixture]
    internal sealed class ViewRegionTests
    {
        [Test]
        public void NoRegionRendersTheFrameAsIs()
        {
            var r = ViewRegion.Parse(new JObject(), 1280, 720);
            Assert.IsFalse(r.Region.HasValue);
            Assert.AreEqual(1280, r.RenderWidth);
            Assert.AreEqual(1, r.Zoom);
        }

        [Test]
        public void RegionRendersZoomTimesLargerAndScalesTheCrop()
        {
            var r = ViewRegion.Parse(JObject.Parse("{\"region\":[100,50,200,100]}"), 1280, 720);
            Assert.AreEqual(2, r.Zoom);
            Assert.AreEqual(2560, r.RenderWidth);
            Assert.AreEqual(new RectInt(200, 100, 400, 200), r.ScaledRegion);
            Assert.AreEqual(2, ViewRegion.Parse(JObject.Parse("{\"region\":[0,0,10,10],\"zoom\":4}"), 2048, 1024).Zoom, "capped at 4096px");
        }

        [Test]
        public void RegionOutsideTheFrameOrWithThreeNumbersIsRejected()
        {
            Assert.Throws<ToolException>(() => ViewRegion.Parse(JObject.Parse("{\"region\":[1200,0,200,10]}"), 1280, 720));
            Assert.Throws<ToolException>(() => ViewRegion.Parse(JObject.Parse("{\"region\":[1,2,3]}"), 1280, 720));
        }

        [Test]
        public void ShiftMovesClipsAndDropsRects()
        {
            var region = new RectInt(100, 50, 200, 100);
            Assert.AreEqual(new RectInt(20, 20, 100, 40), ScreenRects.Shift(new RectInt(110, 60, 50, 20), region, 2));
            Assert.AreEqual(new RectInt(0, 0, 40, 10), ScreenRects.Shift(new RectInt(90, 40, 50, 20), region, 1));
            Assert.AreEqual(0, ScreenRects.Shift(new RectInt(0, 0, 50, 20), region, 2).width);
        }

        [Test]
        public void CropUsesTopLeftOrigin()
        {
            // Top half red, bottom half blue, in image terms (texture rows count from the bottom).
            var tex = new Texture2D(4, 4, TextureFormat.RGB24, false);
            for (int y = 0; y < 4; y++)
            for (int x = 0; x < 4; x++)
                tex.SetPixel(x, y, y >= 2 ? Color.red : Color.blue);
            tex.Apply();
            var top = ImageDraw.Crop(tex, new RectInt(0, 0, 4, 2));
            try
            {
                Assert.AreEqual(Color.red, top.GetPixel(0, 0));
                Assert.AreEqual(Color.red, top.GetPixel(3, 1));
            }
            finally
            {
                Object.DestroyImmediate(top);
                Object.DestroyImmediate(tex);
            }
        }

        [Test]
        public void CubeInFrontOfTheCameraGetsACenteredBox()
        {
            var camGo = new GameObject("rects-test-camera");
            var cube = GameObject.CreatePrimitive(PrimitiveType.Cube);
            try
            {
                var cam = camGo.AddComponent<Camera>();
                cam.fieldOfView = 60f;
                camGo.transform.position = new Vector3(0, 0, -5);
                cube.transform.position = Vector3.zero;
                var items = ScreenRects.Collect(cam, 1280, 720);
                var mine = items.Find(i => i.Go == cube);
                Assert.IsNotNull(mine, "cube is listed");
                var c = mine.Rect.center;
                Assert.AreEqual(640f, c.x, 4f);
                Assert.AreEqual(360f, c.y, 4f);
            }
            finally
            {
                Object.DestroyImmediate(cube);
                Object.DestroyImmediate(camGo);
            }
        }
    }
}
