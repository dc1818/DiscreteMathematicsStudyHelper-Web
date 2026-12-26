import course from "./course.json" with { type: "json" };
export const videos = course;
export type Video = (typeof course)[number];
export const units: Video[][] = [];
for (const video of videos) {
  const last = units.at(-1);
  if (last && video.section && last[0].section === video.section)
    last.push(video);
  else units.push([video]);
}

export type Progress = {
  current: string;
  watched: string[];
  read: string[];
  solved: string[];
  saved: string[];
  notes: Record<string, string>;
  pages: Record<string, number>;
};
export const initial: Progress = {
  current: videos[0].id,
  watched: [],
  read: [],
  solved: [],
  saved: [],
  notes: {},
  pages: {},
};
