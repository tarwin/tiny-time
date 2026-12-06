// ⌘ on the Mac, Ctrl elsewhere — for in-window shortcuts and their labels
export const IS_MAC = (() => { try { return tiny.system.isMacOS(); } catch { return true; } })();
export const mod = (e: KeyboardEvent | MouseEvent) => (IS_MAC ? e.metaKey : e.ctrlKey);
export const keyLabel = (k: string) => (IS_MAC ? '⌘' + k : 'Ctrl+' + k);
export const FILE_MANAGER = IS_MAC ? 'Finder' : (() => { try { return tiny.system.isWindows() ? 'Explorer' : 'Files'; } catch { return 'Files'; } })();
