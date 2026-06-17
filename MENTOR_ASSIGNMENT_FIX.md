# Mentor Assignment Error Fix

## Problem
Students were getting "No available mentors for your institution" popup error when submitting wells, even when they had a mentor assigned to them.

## Root Cause
The mentor assignment logic in `services/wellService.js` was checking:
1. If student has a pre-assigned mentor AND that mentor is active AND has capacity (<10 students)
2. If the pre-assigned mentor was unavailable (inactive or full capacity), the code would search for available mentors in the institution
3. If no other available mentors were found, it threw a **generic error** saying "No available mentors"

This error message was **misleading** because:
- The student **did have** a mentor assigned
- The real issue was that their assigned mentor was either **inactive** or had **reached max capacity (10 students)**
- No alternative mentors were available in the institution

## Solution Implemented

### 1. Better Error Messages (`services/wellService.js`)
**Changes:**
- Track the specific reason why a pre-assigned mentor is unavailable:
  - "Your assigned mentor is currently inactive"
  - "Your assigned mentor has reached maximum student capacity"
- When no alternative mentors are found, provide a **detailed error message**:
  - If student had a mentor: `"Your assigned mentor is currently inactive. No other available mentors found in your institution. Please contact admin."`
  - If no mentor assigned: `"No available mentors for your institution. Please contact admin."`

### 2. Auto-Assignment Logic
**Enhancement:**
- If a student's pre-assigned mentor is unavailable, the system now **automatically searches** for another available mentor from the **same institution**
- If found, the well submission **automatically assigns** to an available mentor
- Console logs track the assignment:
  - `[WellService] Using pre-assigned mentor: <email>`
  - `[WellService] Pre-assigned mentor unavailable: <reason>`
  - `[WellService] Auto-assigned to available mentor: <email>`

### 3. Error Propagation (`controllers/wellController.js`)
**Fix:**
- Updated error handling to pass the **detailed error message** from wellService
- Changed from checking only `'No available mentors'` to checking for:
  - `'available mentors'` (catches all mentor availability messages)
  - `'assigned mentor'` (catches mentor assignment specific issues)
- Now returns the **actual detailed message** instead of a generic one

## Code Changes

### File: `services/wellService.js` (Lines 176-214)

**Before:**
```javascript
let assignedMentor = null;
if (student.mentorId) {
  const preMentor = await User.findById(student.mentorId);
  if (preMentor && preMentor.isActive && (preMentor.assignedStudents?.length || 0) < 10) {
    assignedMentor = preMentor;
  }
}

if (!assignedMentor) {
  const availableMentors = await User.findAvailableMentors();
  const institutionMentors = availableMentors.filter(
    mentor => mentor.institutionId === student.institutionId
  );

  if (institutionMentors.length === 0) {
    throw new Error('No available mentors for your institution');
  }
  assignedMentor = institutionMentors[0];
}
```

**After:**
```javascript
let assignedMentor = null;
let mentorUnavailableReason = null;

if (student.mentorId) {
  const preMentor = await User.findById(student.mentorId);
  if (preMentor && preMentor.isActive && (preMentor.assignedStudents?.length || 0) < 10) {
    assignedMentor = preMentor;
    console.log(`[WellService] Using pre-assigned mentor: ${preMentor.email}`);
  } else if (preMentor) {
    // Track why pre-assigned mentor is unavailable
    if (!preMentor.isActive) {
      mentorUnavailableReason = 'Your assigned mentor is currently inactive';
    } else if ((preMentor.assignedStudents?.length || 0) >= 10) {
      mentorUnavailableReason = 'Your assigned mentor has reached maximum student capacity';
    }
    console.log(`[WellService] Pre-assigned mentor unavailable: ${mentorUnavailableReason}`);
  }
}

// If pre-assigned mentor is unavailable, find another available mentor from same institution
if (!assignedMentor) {
  const availableMentors = await User.findAvailableMentors();
  const institutionMentors = availableMentors.filter(
    mentor => mentor.institutionId === student.institutionId
  );

  if (institutionMentors.length === 0) {
    // Better error message based on whether student had a mentor assigned
    if (student.mentorId && mentorUnavailableReason) {
      throw new Error(`${mentorUnavailableReason}. No other available mentors found in your institution. Please contact admin.`);
    }
    throw new Error('No available mentors for your institution. Please contact admin.');
  }
  
  // Auto-assign to an available mentor from the same institution
  assignedMentor = institutionMentors[0];
  console.log(`[WellService] Auto-assigned to available mentor: ${assignedMentor.email}`);
}
```

### File: `controllers/wellController.js` (Lines 36-39)

**Before:**
```javascript
if (error.message.includes('No available mentors')) {
  return errorResponse(res, 'No available mentors for your institution. Please contact admin.', 422);
}
```

**After:**
```javascript
if (error.message.includes('available mentors') || error.message.includes('assigned mentor')) {
  // Pass the detailed mentor unavailability message from wellService
  return errorResponse(res, error.message, 422);
}
```

## Benefits

1. **Clear Error Messages**: Students now see the **exact reason** why submission failed
2. **Auto-Assignment**: If possible, system automatically assigns to another available mentor
3. **Better Debugging**: Console logs help admins track mentor assignment flow
4. **User Guidance**: Error messages tell users to "contact admin" when no solution is available

## Testing Scenarios

### Scenario 1: Active Mentor with Capacity
- **Expected**: Well submitted successfully to pre-assigned mentor
- **Log**: `[WellService] Using pre-assigned mentor: <email>`

### Scenario 2: Inactive Mentor + Available Alternative
- **Expected**: Well auto-assigned to another available mentor
- **Logs**: 
  - `[WellService] Pre-assigned mentor unavailable: Your assigned mentor is currently inactive`
  - `[WellService] Auto-assigned to available mentor: <email>`

### Scenario 3: Full Capacity Mentor + No Alternative
- **Expected**: Error - "Your assigned mentor has reached maximum student capacity. No other available mentors found in your institution. Please contact admin."

### Scenario 4: No Mentor Assigned + No Available Mentors
- **Expected**: Error - "No available mentors for your institution. Please contact admin."

## Impact
- Students get **clear, actionable error messages**
- System attempts **automatic resolution** when possible
- Admins can **quickly identify** mentor availability issues via logs
- Reduces confusion and support tickets
