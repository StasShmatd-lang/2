/** Photos on one tree. Deleting a photo frees its place. */
export const MAX_PHOTOS_PER_TREE = 600;
/** Upload size after the phone has shrunk the photo (base64 chars). */
export const MAX_PHOTO_CHARS = 400_000;
export const MAX_NAME = 24;
export const MAX_WISH = 70;
export const MAX_TITLE = 60;
/** Trees nobody touched for this long are removed with their photos. */
export const TREE_TTL_DAYS = 14;
export const MAX_TREES_GLOBAL = 3000;
/** One guest video (3 s, ~200 KB usually). */
export const MAX_VIDEO_BYTES = 1_600_000;
/** Videos per tree — keeps the free Neon database small. Photos still work after that. */
export const MAX_VIDEOS_PER_TREE = 400;
