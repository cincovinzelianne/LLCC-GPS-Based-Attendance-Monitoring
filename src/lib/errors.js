export function attendanceError(error) {
  const message = error?.message || '';
  if (message.includes('NOT_AUTHENTICATED')) return 'Please log in again.';
  if (message.includes('CHECKIN_CHALLENGE_REQUIRED') || message.includes('CHECKIN_CHALLENGE_INVALID')) return 'This check-in QR code is missing, expired, or has been replaced. Scan the current code from your instructor.';
  if (message.includes('SESSION_NOT_FOUND')) return 'This session is not available.';
  if (message.includes('OUTSIDE_TIME_WINDOW')) return 'Attendance is not open right now.';
  if (message.includes('INVALID_GPS_ACCURACY')) return 'The GPS accuracy reading is invalid. Refresh your location and try again.';
  if (message.includes('GPS_ACCURACY_TOO_LOW')) return 'Supabase is still using the old 100 m GPS rule. Apply the latest accuracy-aware geofence migration and retry.';
  if (message.includes('GPS_ACCURACY_OUTSIDE_RADIUS')) return 'Your GPS uncertainty extends beyond the venue boundary. Move closer or refresh your location.';
  if (message.includes('OUTSIDE_RADIUS')) {
    const distance = message.split(':')[1];
    return `You are about ${distance || 'outside'} m from the venue. Move closer.`;
  }
  if (message.includes('ALREADY_MARKED')) return 'You have already marked attendance.';
  if (message.includes('INVALID_COORDINATES')) return 'The location reading is invalid. Try again.';
  return 'Could not mark attendance. Please try again.';
}
