const STORAGE_KEY = 'alexblog_pidan_v1';

export const readSavedState = (): Record<string, any> => {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		return parsed && typeof parsed === 'object' ? parsed : {};
	} catch {
		return {};
	}
};

export const writeSavedState = (state: Record<string, unknown>) => {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
	} catch {}
};
