import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";
import { audioManager } from "@/utils/AudioManager";

const musicDir = join(import.meta.dirname, "../../public/music");

describe("the home music", () => {
  it("plays in a loop without any setup by the caller", () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play");

    audioManager.playMusic("home");

    expect(play).toHaveBeenCalledOnce();
    expect(play.mock.contexts[0].loop).toBe(true);
  });

  it("is not preloaded", () => {
    expect(audioManager.getMusic("home").preload).toBe("none");
  });

  // Nothing checks assetUrl() paths at build time.
  it("points to a file under 5 MB in public/music", () => {
    const file = audioManager.getMusic("home").src.split("/music/")[1];

    // readdir compares the exact case, which macOS ignores and Netlify does not.
    expect(readdirSync(musicDir)).toContain(file);
    expect(statSync(join(musicDir, file)).size).toBeLessThan(5_000_000);
  });
});
