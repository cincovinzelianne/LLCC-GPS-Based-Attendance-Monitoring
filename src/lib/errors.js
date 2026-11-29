export function attendanceError(error) {
  const message = error?.message || '';
  if (message.includes('NOT_AUTHENTICATED')) return 'Please log in again.';
  if (message.includes('SESSION_NOT_FOUND')) return 'This session is not available.';
  if (message.includes('OUTSIDE_TIME_WINDOW')) return 'Attendance is not open right now.';
  if (message.includes('GPS_ACCURACY_TOO_LOW')) return 'GPS signal is weak. Move to an open area and try again.';
  if (message.includes('OUTSIDE_RADIUS')) {
    const distance = message.split(':')[1];
    return `You are about ${distance || 'outside'} m from the venue. Move closer.`;
  }
  if (message.includes('ALREADY_MARKED')) return 'You have already marked attendance.';
  if (message.includes('INVALID_COORDINATES')) return 'The location reading is invalid. Try again.';
  return 'Could not mark attendance. Please try again.';
}
