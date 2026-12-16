import { describe, expect, it } from "vitest";
import { parseVideos, youtubeId } from "@/modules/catalog/video";

describe("vídeos do YouTube", () => {
  it("reconhece os formatos de link", () => {
    for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?si=abc", "youtube.com/shorts/dQw4w9WgXcQ",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=30s", "https://www.youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube.com/live/dQw4w9WgXcQ", "dQw4w9WgXcQ"]) {
      expect(youtubeId(u)).toBe("dQw4w9WgXcQ");
    }
  });
  it("recusa o que não é YouTube", () => {
    expect(youtubeId("https://vimeo.com/123456")).toBeNull();
    expect(youtubeId("https://www.youtube.com/@canal")).toBeNull();
    expect(youtubeId("abc")).toBeNull();
  });
  it("lê vários links, sem repetir, e aponta os inválidos", () => {
    expect(parseVideos("https://youtu.be/dQw4w9WgXcQ\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ, https://youtu.be/9bZkp7q19f0\nlink qualquer"))
      .toEqual({ ids: ["dQw4w9WgXcQ", "9bZkp7q19f0"], invalid: ["link qualquer"] });
  });
});
