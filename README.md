# PDF Reader

Read PDFs on an Android tablet or a Windows laptop and mark them up: highlight,
sketch, draw lines, shapes and revision clouds, type text, and pin notes. Turn,
extract and print pages, redact, and sign with a certificate. Works offline and
syncs through your own Google Drive.

**Your PDFs are never stored here.** This repository holds only the app's code.
PDFs and markups stay on your devices and in your own Google Drive. The app has no
way to send a file to GitHub. One feature sends text elsewhere, and only when you ask for
it: AI bookmarks, described below.

## Install

**Windows:** open <https://xincaolibrary-cmd.github.io/PDF-Reader/> in Chrome or Edge
and choose the install button in the address bar. To open PDFs with a double-click,
right-click any PDF, choose **Open with > Choose another app > PDF Reader > Always**.

**Android:** open the [Releases page](https://github.com/xincaolibrary-cmd/PDF-Reader/releases/latest)
on the tablet, download the `.apk` file and open it. Android asks you to allow
installs from your browser the first time. Then tap a PDF anywhere, choose
**Open with**, and pick PDF Reader.

**Sync:** choose **Connect Google Drive** at the bottom of the library page, pick your
Google account and agree. Your files go to your own Drive. See the
[privacy policy](https://xincaolibrary-cmd.github.io/PDF-Reader/privacy.html).
The owner of this copy of the app first follows [the setup guide](docs/GOOGLE-DRIVE-SETUP.md) once.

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

## Good to know

- **Several PDFs at once:** opening a PDF from your files always gives it its own window.
  In the library, use the three dots beside a PDF, or tick **Open each PDF in its own window**.
  All windows share one library, and one of them does the syncing for all.
- **Redact:** drag over what must go. The app shows it shaded and keeps it in your
  library. Copies you save, print or extract have it cut out for good. The whole
  redacted page becomes a picture, so its text can no longer be searched or copied.
  Send the saved copy, never the original.
- **Digital signature:** place it with the signature tool, then choose **Sign**. The
  app can make a certificate for you, or use a `.pfx` or `.p12` file. The certificate
  stays on that device, locked by its password, and is not in backups or Google Drive.
  To sign on a second device, save the certificate file from the page menu and add it there.
  Never upload that file here.
- **Contents:** if a PDF has no table of contents, the app builds one from its headings.
- **AI bookmarks:** in the contents panel, **Make AI bookmarks** sends the PDF's text to
  Google Gemini after you confirm. With a free key, Google may use that text to improve its
  products, so do not use it on confidential PDFs. Redacted areas and your markups are not sent.
  You need your own key from <https://aistudio.google.com/apikey>, added once on each device.
  The key stays on that device. Never put it in this repository. The bookmarks sync between
  your devices and are written into copies you save.
- **Print, turn and extract pages:** in the menu with three dots.

## Work on it

| Folder | What is in it |
| --- | --- |
| `web/` | The app itself: plain JavaScript with no build step, used by both Windows and Android |
| `android/` | The small Android shell around it |
| `tests/` | Browser tests, with a simulated Google Drive |

`npm install`, then `npm start` to run it and `npm test` to test it.
`tools/no-personal-files.sh` runs before the website is published and stops it if a PDF, backup or signing key was added.
GitHub shows a file as soon as it is uploaded, so please never upload a PDF by hand.

Built with [PDF.js](https://github.com/mozilla/pdf.js), [pdf-lib](https://github.com/Hopding/pdf-lib) and [Forge](https://github.com/digitalbazaar/forge). Licences are in `web/lib/licenses.txt` and `web/fonts/LICENSE.txt`.
