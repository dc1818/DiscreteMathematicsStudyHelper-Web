export type Entry = { page: number; text: string };
export type Index = {
  sections: Record<string, number>;
  questions: Record<string, Entry>;
  answers: Record<string, Entry>;
  review: Record<string, number>;
};
export function verify(front: string) {
  const s = front.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    s.includes("discretemathematicsanditsapplications") &&
    s.includes("rosen") &&
    /(?:eighth|8th)edition|edition8|9781259676512/.test(s) &&
    /sets|propositionallogic|graph[s]?theory/.test(s)
  );
}

export function indexPages(pages: string[][], keyOnly = false) {
  const index: Index = { sections: {}, questions: {}, answers: {}, review: {} };
  let section = "",
    mode = keyOnly ? "answers" : "reading",
    active: Entry | undefined;
  const start = (n: string, text: string, page: number) => {
    const table = mode === "answers" ? index.answers : index.questions;
    const id = section + "/" + Number(n);
    active = undefined;
    if (!section || (mode === "answers" && +n % 2 === 0) || table[id]) return;
    active = table[id] = { page, text };
  };
  pages.forEach((lines, i) => {
    const page = i + 1;
    if (
      (lines.some((l) =>
        /^(?:brief )?(?:table of )?contents$/i.test(l.trim()),
      ) ||
        lines.filter((l) => /^\d{1,2}\.\d+\s/.test(l)).length > 5) &&
      mode === "reading"
    )
      return;
    for (const [j, line] of lines.entries()) {
      const s = line
        .trim()
        .replace(/\s+/g, " ")
        .replace(/^E x e r c i s e s$/i, "Exercises");
      if (!s || /^\d+$/.test(s)) continue;
      if (
        (keyOnly || Object.keys(index.sections).length > 0) &&
        /^answers to (?:the )?odd[– -]numbered exercises$/i.test(s)
      ) {
        if (mode !== "answers") {
          mode = "answers";
          section = "";
          active = undefined;
        }
        continue;
      }
      if (/^chapter\s+\d+$/i.test(s)) {
        section = "";
        if (mode !== "answers") mode = "reading";
        active = undefined;
        continue;
      }
      const inline = s.match(/^section\s+(\d{1,2}\.\d{1,2})\s+(?=\d+\.\s)/i);
      if (mode === "answers" && inline) {
        section = inline[1];
        active = undefined;
      }
      const heading = s.match(
        /^(?:section )?((?:1[0-3]|[1-9])\.\d{1,2})(?:\s+[A-Z].*)?$/i,
      );
      if (heading) {
        if (section !== heading[1]) {
          section = heading[1];
          active = undefined;
          if (mode !== "answers") {
            mode = "reading";
            index.sections[section] ??= page;
          }
        }
        continue;
      }
      if (
        /^(key terms and results|review questions|chapter review|self[- ]test|supplementary exercises|computer (projects|exercises)|computations and explorations|writing projects)$/i.test(
          s,
        )
      ) {
        if (section && mode !== "answers")
          index.review[section.split(".")[0] + " · " + s] ??= page;
        active = undefined;
        if (mode === "answers") section = "";
        else mode = "review";
        continue;
      }
      if (/^exercises$/i.test(s) && mode !== "answers") {
        if (mode === "reading") mode = "questions";
        continue;
      }
      if (
        section === "9.4" &&
        mode === "reading" &&
        /^1\. /.test(s) &&
        lines.slice(j + 1).some((l) => /^2\. /.test(l))
      )
        mode = "questions";
      if (!section || (mode !== "answers" && mode !== "questions")) continue;
      const parts =
        mode === "answers"
          ? s.slice(inline?.[0].length ?? 0).split(/\s+(?=\d{1,3}\.\s)/)
          : [s];
      for (const part of parts) {
        const match = part.match(
          /^(?:[*★∗]\s*){0,2}\s*(\d{1,3})\.(?:\s+|$)(.*)/,
        );
        if (match) start(match[1], match[2], page);
        else if (active) active.text = (active.text + " " + part).trim();
      }
    }
  });
  return index;
}
