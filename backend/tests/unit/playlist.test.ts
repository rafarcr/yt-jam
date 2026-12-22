import { describe, expect, it } from "vitest";
import { parseTemporaryPlaylistLocation } from "../../src/infrastructure/youtube-client.js";

describe("temporary youtube playlist", () => {
  it("extrai vídeo e lista do redirect do watch_videos", () => {
    expect(
      parseTemporaryPlaylistLocation("https://www.youtube.com/watch?v=Kr4EQDVETuA&list=TLGGlAEnSYg1Ef4yMjEyMjAyNg"),
    ).toEqual({
      videoId: "Kr4EQDVETuA",
      playlistId: "TLGGlAEnSYg1Ef4yMjEyMjAyNg",
    });
  });

  it("rejeita redirect sem lista temporária", () => {
    expect(parseTemporaryPlaylistLocation("https://www.youtube.com/watch?v=Kr4EQDVETuA")).toBeNull();
  });
});
