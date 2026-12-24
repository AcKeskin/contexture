using System;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace UnityMcp.Editor.Tools.Vision
{
    /// <summary>
    /// What each number on a view_game 'marks' image is: name, hierarchy path, instanceId and
    /// the box in that image's pixels. Text, so positions and sizes come from the scene, not
    /// from reading the picture.
    /// </summary>
    [UnityMcpTool("screen_rects")]
    internal sealed class ScreenRectsTool : IUnityMcpTool
    {
        public string Name => "screen_rects";

        public string Description =>
            "List the numbered boxes view_game draws with marks=true: renderers and camera/world-space " +
            "UI the main camera sees, in scene order, each with n, name, path, instanceId, kind and " +
            "x/y/w/h in pixels of that image (top-left origin). Pass the same width/height/region/zoom " +
            "as the view_game call. Screen Space - Overlay UI is not in a camera render, so it is not listed.";

        public JObject InputSchema => new JObject
        {
            ["type"] = "object",
            ["properties"] = new JObject
            {
                ["width"] = new JObject { ["type"] = "integer", ["minimum"] = 16, ["maximum"] = 4096, ["default"] = 1280 },
                ["height"] = new JObject { ["type"] = "integer", ["minimum"] = 16, ["maximum"] = 4096, ["default"] = 720 },
                ["region"] = new JObject
                {
                    ["type"] = "array",
                    ["items"] = new JObject { ["type"] = "integer" },
                    ["minItems"] = 4,
                    ["maxItems"] = 4,
                },
                ["zoom"] = new JObject { ["type"] = "integer", ["minimum"] = 1, ["maximum"] = 4, ["default"] = 2 },
            },
            ["additionalProperties"] = false,
        };

        public Task<ToolResult> InvokeAsync(JObject @params, ToolContext ctx)
        {
            int width = Mathf.Clamp(@params["width"]?.Value<int>() ?? 1280, 16, 4096);
            int height = Mathf.Clamp(@params["height"]?.Value<int>() ?? 720, 16, 4096);
            var camera = CameraCapture.ResolveMainCamera();
            if (camera == null)
                throw new InvalidOperationException("screen_rects: no enabled Camera found in any loaded scene.");

            var frame = ViewRegion.Parse(@params, width, height);
            var items = ScreenRects.Collect(camera, width, height);
            return Task.FromResult(ToolResult.Json(new JObject
            {
                ["camera"] = camera.name,
                ["width"] = frame.Region?.width * frame.Zoom ?? width,
                ["height"] = frame.Region?.height * frame.Zoom ?? height,
                ["items"] = ScreenRects.ToJson(items, frame.Region, frame.Zoom),
            }));
        }
    }
}
