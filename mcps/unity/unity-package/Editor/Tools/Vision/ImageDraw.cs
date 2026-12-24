using System.Collections.Generic;
using UnityEngine;

namespace UnityMcp.Editor.Tools.Vision
{
    /// <summary>
    /// Crop and numbered-box drawing on a Texture2D, in top-left pixel coordinates (Unity
    /// textures count rows from the bottom). Same look as the visual skill's look.mjs marks:
    /// magenta boxes, labels on a white plate outside the box.
    /// </summary>
    internal static class ImageDraw
    {
        private static readonly Color32 Ink = new Color32(255, 0, 170, 255);
        private static readonly Color32 Paper = new Color32(255, 255, 255, 255);

        // 5x7 digits, one string per row, top row first.
        private static readonly string[][] Digits =
        {
            new[] { "01110", "10001", "10011", "10101", "11001", "10001", "01110" },
            new[] { "00100", "01100", "00100", "00100", "00100", "00100", "01110" },
            new[] { "01110", "10001", "00001", "00010", "00100", "01000", "11111" },
            new[] { "11110", "00001", "00001", "01110", "00001", "00001", "11110" },
            new[] { "00010", "00110", "01010", "10010", "11111", "00010", "00010" },
            new[] { "11111", "10000", "11110", "00001", "00001", "10001", "01110" },
            new[] { "00110", "01000", "10000", "11110", "10001", "10001", "01110" },
            new[] { "11111", "00001", "00010", "00100", "01000", "01000", "01000" },
            new[] { "01110", "10001", "10001", "01110", "10001", "10001", "01110" },
            new[] { "01110", "10001", "10001", "01111", "00001", "00010", "01100" },
        };

        /// <summary>A new texture holding the top-left-origin region of src. Caller destroys it.</summary>
        public static Texture2D Crop(Texture2D src, RectInt region)
        {
            int x = Mathf.Clamp(region.x, 0, src.width - 1);
            int y = Mathf.Clamp(region.y, 0, src.height - 1);
            int w = Mathf.Clamp(region.width, 1, src.width - x);
            int h = Mathf.Clamp(region.height, 1, src.height - y);
            var dst = new Texture2D(w, h, TextureFormat.RGB24, mipChain: false);
            dst.SetPixels(src.GetPixels(x, src.height - y - h, w, h));
            dst.Apply();
            return dst;
        }

        /// <summary>Draws each numbered rect (top-left coordinates) and its number.</summary>
        public static void Marks(Texture2D tex, IEnumerable<(int n, RectInt rect)> marks)
        {
            var px = tex.GetPixels32();
            int w = tex.width, h = tex.height;
            int scale = Mathf.Max(2, Mathf.RoundToInt(Mathf.Max(w, h) / 700f));
            int thick = Mathf.Max(1, scale - 1);

            void Set(int x, int y, Color32 c)
            {
                if (x < 0 || y < 0 || x >= w || y >= h) return;
                px[(h - 1 - y) * w + x] = c;
            }

            foreach (var (n, r) in marks)
            {
                if (r.width <= 0 || r.height <= 0) continue;
                for (int t = 0; t < thick; t++)
                {
                    for (int x = r.xMin; x < r.xMax; x++) { Set(x, r.yMin + t, Ink); Set(x, r.yMax - 1 - t, Ink); }
                    for (int y = r.yMin; y < r.yMax; y++) { Set(r.xMin + t, y, Ink); Set(r.xMax - 1 - t, y, Ink); }
                }

                string text = n.ToString();
                int lw = text.Length * 6 * scale + scale * 3;
                int lh = 7 * scale + scale * 4;
                // Above the box when there is room, else to its left, so the label never hides what it marks.
                bool above = r.yMin - lh >= 0;
                int lx = above ? Mathf.Max(0, r.xMin) : Mathf.Max(0, r.xMin - lw);
                int ly = above ? r.yMin - lh : Mathf.Max(0, r.yMin);
                for (int yy = 0; yy < lh; yy++)
                for (int xx = 0; xx < lw; xx++)
                {
                    bool edge = xx == 0 || yy == 0 || xx == lw - 1 || yy == lh - 1;
                    Set(lx + xx, ly + yy, edge ? Ink : Paper);
                }
                for (int k = 0; k < text.Length; k++)
                {
                    var glyph = Digits[text[k] - '0'];
                    for (int gy = 0; gy < 7; gy++)
                    for (int gx = 0; gx < 5; gx++)
                    {
                        if (glyph[gy][gx] != '1') continue;
                        for (int a = 0; a < scale; a++)
                        for (int b = 0; b < scale; b++)
                            Set(lx + 2 * scale + (k * 6 + gx) * scale + a, ly + 2 * scale + gy * scale + b, Ink);
                    }
                }
            }

            tex.SetPixels32(px);
            tex.Apply();
        }
    }
}
