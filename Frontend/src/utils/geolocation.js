// Promise wrapper for the browser Geolocation API. Only ever called from a
// user action (a button), never on page load.
export function getCurrentPosition({ timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser cannot share its location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: Number(position.coords.latitude.toFixed(5)),
          longitude: Number(position.coords.longitude.toFixed(5)),
          accuracyM: Math.round(position.coords.accuracy),
        }),
      (error) =>
        reject(
          new Error(
            error.code === 1
              ? "Location permission was denied. You can still describe where you are in words."
              : "We could not get your location. You can still describe where you are in words.",
          ),
        ),
      { enableHighAccuracy: true, timeout, maximumAge: 60000 },
    );
  });
}
