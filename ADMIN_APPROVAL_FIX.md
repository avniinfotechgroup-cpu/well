# Admin Well Approval Permission Fix - COMPLETE

## Problem
Admin users were unable to approve or reject wells. They were getting "You do not have permission to perform this action" error (403 Forbidden).

## Root Cause
1. **authService.js** - Permission check only allowed MENTOR role for `approve_well` and `reject_well` actions
2. **routes/wells.js** - Routes used `requireMentor` middleware which blocked Admin/Superadmin access
3. **approvalWorkflowService.js** - Service had hardcoded check that `well.mentorId === approverId`, which failed for Admins since they're not the assigned mentor

## Changes Made

### 1. services/authService.js
**Before:**
```javascript
case 'approve_well':
case 'reject_well':
  return user.role === USER_ROLES.MENTOR;
```

**After:**
```javascript
case 'approve_well':
case 'reject_well':
  return [USER_ROLES.MENTOR, USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(user.role);
```

### 2. routes/wells.js
**Before:**
```javascript
router.put('/:id/approve', 
  auth, 
  requireMentor,  // ❌ Only mentor allowed
  ...
);

router.put('/:id/reject', 
  auth, 
  requireMentor,  // ❌ Only mentor allowed
  ...
);
```

**After:**
```javascript
router.put('/:id/approve', 
  auth, 
  requireMentorOrAdmin,  // ✅ Mentor, Admin, Superadmin allowed
  ...
);

router.put('/:id/reject', 
  auth, 
  requireMentorOrAdmin,  // ✅ Mentor, Admin, Superadmin allowed
  ...
);
```

### 3. services/approvalWorkflowService.js
**Before:**
```javascript
async approveWell(wellId, mentorId, remarks = '') {
  // ...
  // Verify mentor has access to this well
  if (well.mentorId._id.toString() !== mentorId.toString()) {
    throw new Error(MESSAGES.ERROR.FORBIDDEN);  // ❌ Blocks admins
  }
  // ...
}
```

**After:**
```javascript
async approveWell(wellId, approverId, remarks = '', approverRole = null) {
  // Get approver's role if not provided
  if (!approverRole) {
    const approver = await User.findById(approverId).select('role');
    approverRole = approver.role;
  }
  
  // Verify access: Mentors can only approve their assigned wells, Admins/Superadmins can approve any well
  const isAdmin = [USER_ROLES.ADMIN, USER_ROLES.SUPERADMIN].includes(approverRole);
  const isMentor = approverRole === USER_ROLES.MENTOR;
  
  if (isMentor && well.mentorId._id.toString() !== approverId.toString()) {
    throw new Error(MESSAGES.ERROR.FORBIDDEN);
  }
  
  if (isAdmin) {
    console.log('✅ Admin/Superadmin - Access granted to approve any well');
  }
  // ...
  
  // Check if mentor is eligible for batch honorarium (only for mentors, not admins)
  let mentorBatchResult = null;
  if (isMentor) {
    mentorBatchResult = await honorariumService.checkAndCreateMentorBatch(approverId);
  }
}
```

Similar changes made to `rejectWell()` method.

### 4. controllers/wellController.js
**Before:**
```javascript
async approveWell(req, res) {
  const mentorId = req.user._id;
  const result = await approvalWorkflowService.approveWell(id, mentorId, remarks);
}
```

**After:**
```javascript
async approveWell(req, res) {
  const approverId = req.user._id;
  const approverRole = req.user.role;
  const result = await approvalWorkflowService.approveWell(id, approverId, remarks, approverRole);
}
```

Similar changes made to `rejectWell()` method.

### 5. Updated comments in controllers/wellController.js
- "Approve well (mentor only)" → "Approve well (mentor, admin, or superadmin)"
- "Reject well (mentor only)" → "Reject well (mentor, admin, or superadmin)"

## Result
✅ Admin and Superadmin can now approve/reject ANY well
✅ Mentor can only approve/reject their ASSIGNED wells
✅ Permission checks work at middleware, service, and business logic levels
✅ Mentor batch honorarium only calculated for mentors, not admins
✅ Proper logging shows approver role

## Testing
Test with Admin user:
1. Login as Admin
2. Navigate to well details page
3. Click "Approve" or "Reject" button
4. Should work without 403 Forbidden errors

## Files Modified
- `services/authService.js`
- `routes/wells.js`
- `services/approvalWorkflowService.js`
- `controllers/wellController.js`

## Business Logic Preserved
- Student honorarium (₹200) is created for approved wells regardless of who approves
- Mentor batch honorarium (₹2000 for 10 wells) is only calculated when a MENTOR approves, not when Admin approves
- All notifications and audit logs work correctly with the approver's ID and role
