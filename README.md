# Discrete Mathematics Study Helper

A standalone browser version of Discrete Mathematics Textbook Helper. Follow [Trefor Bazett’s discrete math playlist](https://www.youtube.com/playlist?list=PLHXZ9OQGMqxersk8fUxiUMSIx0DBqsKZS) in 44 units. Consecutive lectures that share a primary section are grouped. The introduction and closing lesson are video only.

## Run locally

For the prebuilt package, extract all files and double-click `Start-Study-Helper.cmd` on Windows with Node.js 24 installed. On other platforms run `node preview.mjs` and open http://127.0.0.1:4173. Keep the terminal open while studying. This launcher serves only the built website on loopback. Use the same address each time to keep your library available.

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. For a release, run `npm test`, `npm run build` and `npm run preview`. Use HTTP on localhost or HTTPS on a host so YouTube can identify the embedding origin.

For Cloudflare Pages, connect this repository, use Node 24, set the build command to `npm run build` and the output directory to `dist`. No API keys, functions or database are required. The static headers in `public/_headers` restrict connections and permit the YouTube player.

## Study

- Search the outline by lecture title or section. Save units with the bookmark button. Watch online or choose a local video for this session. Mark lectures complete manually.
- To use Read and Practice, open Library and choose your own searchable PDF of Kenneth H. Rosen’s *Discrete Mathematics and Its Applications*, eighth edition. An optional answer PDF should use section headings like “Section 2.1” and numbered answers.
- Import checks title, author, edition and subject evidence. Browser storage holds the PDFs, extracted indexes and progress for this origin and browser profile. Removing a file removes its index. Clearing site data also erases progress. Changing domains starts a separate library.
- Review your written solutions against available odd-numbered answers. This is self-assessment. Use the page links to verify mathematical notation, figures and question boundaries.

## Port scope

The course metadata comes from the [desktop 2.8.12 release](https://github.com/dc1818/DiscreteMathematicsStudyHelper/releases/tag/2.8.12). Only lecture identifiers, titles, durations, ordering, topics and section references are included. See DESKTOP-LICENSE.txt for the upstream notice. No books, solutions, videos, extracted PDF text or executables are distributed. YouTube receives player requests when a lecture opens. The app does not send imported files or written work to a server.

PDF.js and a TypeScript indexer replace the desktop parsing pipeline. Text order, columns, scans, complex equations and nonstandard headings can affect detection. There is no OCR, native region export, desktop database migration or automatic proof grading. Tests use synthetic examples. The original textbook is not a test fixture.

## Future integration

Interview Study Helper is a separate project. The named DiscreteMath component takes an optional onProgress callback for the parent application. It reports the current YouTube ID, watched IDs, saved unit IDs, read sections and completed exercise IDs. Notes, PDF pages and file data remain private. The standalone entry point mounts it without authentication or remote sync. The host can import the course data separately from src/course.ts.
