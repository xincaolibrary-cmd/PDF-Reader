# Connect your Google Drive

You do this once, on a computer, signed in to the Google account whose Drive you
want to use. It is free. It gives you two IDs: one for Windows, one for Android.

## 1. Create the project and the Windows ID

1. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview) and choose **Get started**.
2. For the audience, choose **Personal**. Only your own Google account will be able
   to sign in, and Google asks for no app review. This choice cannot be changed later.
3. Choose **Web application** as the type.
4. Under **Authorized JavaScript origins**, add `https://xincaolibrary-cmd.github.io`
   with nothing after it. If the first screen does not ask, open **Clients**, choose
   the new client, and add it there.
5. Copy the **Client ID**. It ends in `.apps.googleusercontent.com`. You do not need the client secret.
6. Put the Client ID between the quotes after `googleClientId` in `web/config.js`. On GitHub, open that file and choose the pencil to edit it. It is not a password and may be public.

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
**Connect Google Drive** at the bottom of the library page on each device.

## What the app can see

It asks for the `drive.file` permission, which only covers files the app made
itself. It cannot see the rest of your Drive. It keeps everything in a private
folder called **PDF Reader** and never shares it. A PDF you put in that folder by
hand will not appear in the app, so add PDFs from inside the app.

In a browser, Google's sign-in lasts one hour. After that the Windows app renews it
the next time you open or close a PDF, and a small Google window may appear briefly.
