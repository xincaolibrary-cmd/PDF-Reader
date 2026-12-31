package app.pdfreader;

/** A window of its own for one PDF. Opening the same PDF from the same place again brings its window back. */
public class DocumentActivity extends MainActivity {
    @Override protected void leaveWindow() { finishAndRemoveTask(); }

    /** The same, for the Share menu, where each PDF always gets a new window. */
    public static class Shared extends DocumentActivity { }
}
