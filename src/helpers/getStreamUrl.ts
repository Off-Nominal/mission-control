import { RLLEntity } from "rocket-launch-live-client";

export const STREAM_UNAVAILABLE = "Unavailable";

export const getStreamUrl = (media?: RLLEntity.Media | null): string => {
  if (media?.youtube_vidid) {
    return `https://www.youtube.com/watch?v=${media.youtube_vidid}`;
  }

  return media?.media_url || STREAM_UNAVAILABLE;
};
