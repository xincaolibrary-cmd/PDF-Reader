# PDF Reader

Read PDFs on an Android tablet or a Windows laptop and mark them up: highlight,
sketch, draw lines, shapes and revision clouds, and pin notes. Works offline and
syncs through your own Google Drive.

**Your PDFs are never stored here.** This repository holds only the app's code.
PDFs and markups stay on your devices and in your own Google Drive. The app has no
way to send a file to GitHub.

## Install

**Windows:** open <https://xincaolibrary-cmd.github.io/PDF-Reader/> in Chrome or Edge
and choose the install button in the address bar. To open PDFs with a double-click,
right-click any PDF, choose **Open with > Choose another app > PDF Reader > Always**.

**Android:** open the [Releases page](https://github.com/xincaolibrary-cmd/PDF-Reader/releases/latest)
on the tablet, download the `.apk` file and open it. Android asks you to allow
installs from your browser the first time. Then tap a PDF anywhere, choose
**Open with**, and pick PDF Reader.

**Sync:** follow [Connect your Google Drive](docs/GOOGLE-DRIVE-SETUP.md) once.

Opening a PDF adds a copy to the app's library. Your original file is not changed.
Use the download button to save a copy that has your markups in it.

## Put it on GitHub the first time

1. The repository must be **public** for the free website to work. Only the app's code is in it.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Open **Add file > Upload files**. Unzip the package on your computer, open the
   unzipped folder, select everything inside it (including `.github`), drag it onto
   the page, and choose **Commit changes**.
4. Open the **Actions** tab. When **Publish website** has a green tick, the Windows
   address above works. If it failed because step 2 was not done yet, do step 2, open
   the failed run and choose **Re-run all jobs**.
5. On the **Releases** page choose **Create a new release**, type the tag `v2.0.0`,
   attach the `.apk` file, and publish it.

## Update

1. Upload the new files the same way. Files with the same name are replaced.
2. Create a new release with the new number as its tag, such as `v2.1.0`, and attach the new `.apk`.

Windows then shows a restart button on the library page, and Android shows a button
for the new release. Windows only notices when the number in `web/version.js` has changed.

An Android update installs over the old app only if it is signed with the same key.
The key is kept outside this repository. Never upload it here.

## Work on it

| Folder | What is in it |
| --- | --- |
| `web/` | The app itself: plain JavaScript with no build step, used by both Windows and Android |
| `android/` | The small Android shell around it |
| `tests/` | Browser tests, with a simulated Google Drive |

`npm install`, then `npm start` to run it and `npm test` to test it.
`tools/no-personal-files.sh` runs before the website is published and stops it if a PDF, backup or signing key was added.
GitHub shows a file as soon as it is uploaded, so please never upload a PDF by hand.

Built with [PDF.js](https://github.com/mozilla/pdf.js) and [pdf-lib](https://github.com/Hopding/pdf-lib). Licences are in `web/lib/licenses.txt` and `web/fonts/LICENSE.txt`.
