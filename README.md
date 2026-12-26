# Discrete Mathematics & Interview Study Helper

A standalone browser version of Discrete Mathematics Textbook Helper. Follow [Trefor Bazett’s discrete math playlist](https://www.youtube.com/playlist?list=PLHXZ9OQGMqxersk8fUxiUMSIx0DBqsKZS) in 44 units. Consecutive lectures that share a primary section are grouped. The introduction and closing lesson are video only.

## Run locally

For the prebuilt package, extract all files and double-click `Start-Study-Helper.cmd` on Windows with Node.js 24 installed. On other platforms run `node preview.mjs` and open http://127.0.0.1:4173. Keep the terminal open while studying. This launcher serves only the built website on loopback. Use the same address each time to keep your library available.

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. For a release, run `npm test`, `npm run build` and `npm run preview`. Use HTTP on localhost or HTTPS on a host so YouTube can identify the embedding origin.

The regular build serves the static app from `dist`. Local progress uses this browser profile and origin. The hosted version adds an authenticated Worker and D1. To verify the Worker bundle without hosting credentials, use `npm run check:worker` after a static build.

## Mathematics

- Open Library, confirm you own the materials, and select a searchable PDF of Kenneth H. Rosen’s *Discrete Mathematics and Its Applications*, eighth edition. You may supply a separate answer PDF with numbered answers under section headings. No textbook, solution files, videos, installers or extracted text are included.
- Read uses one-based physical PDF pages. It locates headings using bookmarks, text size, position and title, then clips the start and end to the assigned material. Exercise headings, chapter material or the next section end the reading. When a boundary cannot be verified, enter both page numbers. **Adjust pages** saves a correction for this copy. It can also restore automatic detection. Old indexes are upgraded locally. There is no OCR. Scans and unusual layouts can require correction.
- The section panel lists primary, direct and background lectures, including those from other units. Replaying a lecture retains the route back to that section and its page. Each lecture lists the corresponding readings. Mark completion manually. Use Practice to work on questions, check the original page and reveal available odd-numbered answers.
- Course metadata comes from [desktop release 2.8.12](https://github.com/dc1818/DiscreteMathematicsStudyHelper/releases/tag/2.8.12). See DESKTOP-LICENSE.txt. Tests use synthetic examples.

## Interview prep

Open Interview prep for daily assignments, the question bank, spaced repetition, custom cards, an error log, resources, and course progress. Learning tracks includes Rust and algorithms. The schedule also covers The Odin Project, CS50P and JavaScript. After textbook import, the math block can appear on study days. It opens the same reader and can be marked complete separately from individual lessons. Sunday remains a rest day.

The interview dashboard and workspaces are adapted from [dc1818/interview-helper](https://github.com/dc1818/interview-helper/tree/3fb1a19cf2692b74adb6b18f7762dbd78aaff134). The shared reader replaces the earlier math module. Original interview storage keys are preserved for the same browser origin. Data from a different domain does not automatically transfer.

YouTube receives embed requests when watching online. JavaScript and web previews run in sandboxed frames. Python loads Pyodide on demand from jsDelivr. Rust source goes to the public Rust Playground only when you choose that run action. Network availability can affect these tools. Local practice tests are independent of official course and LeetCode judges. Lucide icons retain their license in public/interview/assets.

## Cloud progress

Use Cloud to save or merge completion data across devices. The shared snapshot contains watched and saved video IDs, numbered readings, completed exercise IDs, daily block IDs, track progress and ratings for built-in questions. Merging takes the union of completions and the furthest track position. Use Replace with this device to propagate an undo, or delete the cloud copy independently. Browser storage still contains the local copy. PDFs, extracted content, video files, page choices, notes, drafts, error details and custom cards are excluded. Reimport owned PDFs on each device or new origin.

The private deployment has a host-managed manifest with a D1 binding named DB. Its build packages the static assets into a Worker, and the host applies the schema in drizzle/ before deployment. The API relies on the hosting dispatcher to authenticate visitors and set the trusted user ID header. Do not expose this Worker directly on an untrusted origin. A standalone deployment needs its own trusted identity layer. No database credentials or hosting identity are required for a static build.
