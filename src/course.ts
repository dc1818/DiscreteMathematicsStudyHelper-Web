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

import metadata from "./sections.json" with { type: "json" };
export const sectionTitles: Record<string, string> = metadata.titles;
const context: Record<string, number[]> = metadata.context;
export function sectionLabel(id: string) {
  return sectionTitles[id]
    ? "§ " + id + " · " + sectionTitles[id]
    : /^\d+\.\d+$/.test(id)
      ? "§ " + id
      : id;
}
export function connection(v: Video, id: string) {
  if (!id) return;
  if (v.section === id) return "Primary";
  if (v.related.includes(id))
    return context[id]?.includes(v.number) ? "Background" : "Direct";
}
export function sectionVideos(id: string) {
  return videos.filter((v) => connection(v, id));
}
