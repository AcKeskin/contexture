using System;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace UnityMcp.Editor.Tools.Vision
{
    /// <summary>
    /// Renders the active scene's main camera (or first enabled camera) into a PNG and
    /// returns it as image content. Edit-mode safe — captures via temporary RenderTexture
    /// rather than the Game View. Shared capture path lives in CameraCapture.
    /// </summary>
    [UnityMcpTool("view_game")]
    internal sealed class ViewGameTool : IUnityMcpTool
    {
        public string Name => "view_game";

        public string Description =>
            "Render the active scene's main camera (or first enabled camera) to a PNG and " +
            "return it inline. Optional 'width'/'height' override the capture resolution " +
            "(defaults to 1280x720). Optional 'region' [x,y,w,h] (pixels of that frame, top-left origin) " +
            "returns only that part, rendered 'zoom' times larger (1-4, default 2) for real detail, not " +
            "enlarged pixels. Optional 'marks': true draws numbered boxes on renderers and camera/world-space " +
            "UI; screen_rects with the same width/height/region/zoom returns what each number is. " +
            "Returns a PNG image MCP content block.";

        public JObject InputSchema => new JObject
        {
            ["type"] = "object",
            ["properties"] = new JObject
            {
                ["width"] = new JObject
                {
                    ["type"] = "integer",
                    ["minimum"] = 16,
                    ["maximum"] = 4096,
                    ["default"] = 1280,
                },
                ["height"] = new JObject
                {
                    ["type"] = "integer",
                    ["minimum"] = 16,
                    ["maximum"] = 4096,
                    ["default"] = 720,
                },
                ["region"] = new JObject
                {
                    ["type"] = "array",
                    ["items"] = new JObject { ["type"] = "integer" },
                    ["minItems"] = 4,
                    ["maxItems"] = 4,
                    ["description"] = "[x, y, w, h] in pixels of the width x height frame, top-left origin.",
                },
                ["zoom"] = new JObject { ["type"] = "integer", ["minimum"] = 1, ["maximum"] = 4, ["default"] = 2 },
                ["marks"] = new JObject { ["type"] = "boolean", ["default"] = false },
            },
            ["additionalProperties"] = false,
        };

        public Task<ToolResult> InvokeAsync(JObject @params, ToolContext ctx)
        {
            int width = @params["width"]?.Value<int>() ?? 1280;
            int height = @params["height"]?.Value<int>() ?? 720;
            width = Mathf.Clamp(width, 16, 4096);
            height = Mathf.Clamp(height, 16, 4096);

            var camera = CameraCapture.ResolveMainCamera();
            if (camera == null)
            {
                throw new InvalidOperationException(
                    "view_game: no enabled Camera found in any loaded scene. Add a camera tagged 'MainCamera' " +
                    "or any enabled Camera component to the scene.");
            }

            var frame = ViewRegion.Parse(@params, width, height);
            var tex = CameraCapture.RenderCameraToTexture(camera, frame.RenderWidth, frame.RenderHeight);
            try
            {
                if (frame.Region != null)
                {
                    var cropped = ImageDraw.Crop(tex, frame.ScaledRegion);
                    UnityEngine.Object.DestroyImmediate(tex);
                    tex = cropped;
                }
                if (@params.Value<bool?>("marks") ?? false)
                {
                    var items = ScreenRects.Collect(camera, width, height);
                    ImageDraw.Marks(tex, items.Select(i => (i.N, ScreenRects.Shift(i.Rect, frame.Region, frame.Zoom))));
                }
                byte[] png = tex.EncodeToPNG();
                return Task.FromResult(ToolResult.Png(png));
            }
            finally
            {
                UnityEngine.Object.DestroyImmediate(tex);
            }
        }
    }
}
