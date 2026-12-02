// Some mobile browsers do not honor geolocation timeout while awaiting permission.
export function checkLocationPermission(
  geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined,
  onResult: (status: 'granted' | 'denied') => void,
  deadlineMs = 6000,
) {
  let active = true;
  const report = (status: 'granted' | 'denied') => { if (active) onResult(status); };
  const deadline = setTimeout(() => report('granted'), deadlineMs);
  if (!geolocation) {
    clearTimeout(deadline);
    report('granted');
  } else {
    try {
      geolocation.getCurrentPosition(
        () => { clearTimeout(deadline); report('granted'); },
        error => { clearTimeout(deadline); report(error.code === 1 ? 'denied' : 'granted'); },
        { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 },
      );
    } catch {
      clearTimeout(deadline);
      report('granted');
    }
  }
  return () => { active = false; clearTimeout(deadline); };
}