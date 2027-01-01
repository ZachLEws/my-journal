// No console window behind the journal in the released app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    my_journal_lib::run()
}
