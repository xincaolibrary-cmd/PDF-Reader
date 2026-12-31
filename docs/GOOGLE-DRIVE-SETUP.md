# Turn on Google Drive in this app

The owner of the app does this once, on a computer. It is free. After that, anyone
who uses the app taps **Connect Google Drive**, chooses their Google account and
agrees. They have nothing to set up, and each person's files go to their own Drive.

Use a personal Google account. A work account may be blocked by the company.
Upload app version 2.3.1 or later to GitHub first, because step 3 below links to its privacy page.

## 1. Create the project and the Windows ID

1. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and choose **Get started**.
2. For the audience, choose **External**, so that any Google account can sign in.
   Do not choose **Personal**: it only lets your own account in, and cannot be changed
   later. If you already made a Personal project, start a new project.
   The **user support email** may be shown to everyone who signs in, so use an
   address you are happy to make public.
3. Open **Branding** and fill in the links, then save. No logo is needed.
   - Home page: `https://xincaolibrary-cmd.github.io/PDF-Reader/about.html`
   - Privacy policy: `https://xincaolibrary-cmd.github.io/PDF-Reader/privacy.html`
   - Authorized domain: `xincaolibrary-cmd.github.io`
4. Open **Audience** and choose **Publish app**. Otherwise sign-ins only work for
   listed test users and stop after seven days.
5. Open **Clients**, choose **Create client**, and choose **Web application** as the type.
6. Under **Authorized JavaScript origins**, add `https://xincaolibrary-cmd.github.io`
   with nothing after it.
7. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`. You do not need the client secret.
8. Put the Client ID between the quotes after `googleClientId` in `web/config.js`. On GitHub, open that file and choose the pencil to edit it. It is not a password and may be public.

## 2. Create the Android ID, in the same project

Open **Clients**, choose **Create client**, then **Android**, and enter:

- Package name: `app.pdfreader.markup`
- SHA-1: `72:E2:6E:B0:FB:37:B4:20:78:99:3D:6E:0A:1E:5B:66:66:F9:12:CE`

There is nothing to copy back. Both IDs must be in the same project, or the two
devices will not see each other's files.

## 3. Turn on Drive

Open the [Google Drive API page](https://console.cloud.google.com/apis/library/drive.googleapis.com),
check that your project is selected at the top, and choose **Enable**.

New settings can take from five minutes to a few hours to work. Then choose
**Connect Google Drive** at the bottom of the library page on each device. Try it on
Windows and on a tablet before you share the app.

## What the app can see

It asks for the `drive.file` permission, which only covers files the app made
itself. Google counts this as non-sensitive, so its "unverified app" warning and
100-user limit do not apply. The sign-in page may show the web address instead of
the app's name until Google has verified the app's name, which is optional. It cannot see the rest of your Drive. It keeps everything in a private
folder called **PDF Reader** and never shares it. A PDF you put in that folder by
hand will not appear in the app, so add PDFs from inside the app.

In a browser, Google's sign-in lasts one hour. After that the Windows app renews it
the next time you open or close a PDF, and a small Google window may appear briefly.
