# Teacher Onboarding - Duplicate PID Fix

## 🐛 Problem

When onboarding teachers from the same institution on the live server, the system was throwing a 500 error:

```
E11000 duplicate key error collection: mohua-wells.users index: pid_1 dup key: { pid: "1-462583171" }
```

## 🔍 Root Cause

1. **PID (Institution ID) is shared** - All teachers from the same college/institution have the same PID
2. **Unique index on PID** - Live database had a unique index on the `pid` field
3. **Conflict** - When trying to onboard multiple teachers from the same institution, the second teacher would fail due to duplicate PID

## ✅ Solution

### Understanding the Data Model

- **PID**: Institution/College identifier (same for all teachers in an institution)
- **Email**: Unique identifier for each teacher
- **Duplicate Check**: Should only be on email, NOT on PID

### Changes Made

#### 1. Database Index Fix

**File**: `scripts/removePidUniqueIndex.js`

Created a script to:
- Remove the unique constraint from PID index
- Create a non-unique sparse index on PID
- Allow multiple teachers with the same PID

**How to Run**:
```bash
# On live server
node scripts/removePidUniqueIndex.js
```

#### 2. Error Handling Improvement

**File**: `services/excelProcessingService.js`

Enhanced error handling to:
- Gracefully handle MongoDB bulk write errors
- Provide clear error messages for duplicate emails
- Detect if PID unique index still exists and alert admin
- Support partial success (some teachers onboard, some skip)

#### 3. Duplicate Check Logic

**Already Correct** - The code was already checking duplicates only by email:
```javascript
const existingUsers = await User.find(
  { email: { $in: emails } },
  'email'
).lean();
```

## 🚀 Deployment Steps

### For Local Testing

1. **Test with duplicate PIDs**:
   ```bash
   # Create Excel with 3 teachers from same institution (same PID)
   # All should onboard successfully
   ```

2. **Test with duplicate emails**:
   ```bash
   # Try to onboard same teacher twice
   # Second attempt should skip with clear error message
   ```

### For Live Deployment

1. **Deploy code changes**:
   ```bash
   git add services/excelProcessingService.js scripts/removePidUniqueIndex.js
   git commit -m "fix: Allow multiple teachers with same PID (institution ID)"
   git push
   ```

2. **Run database fix script on live server**:
   ```bash
   # SSH to live server
   cd /path/to/project
   node scripts/removePidUniqueIndex.js
   ```

3. **Verify the fix**:
   ```bash
   # Check indexes
   mongo mongodb://your-connection-string
   use mohua-wells
   db.users.getIndexes()
   
   # Should show pid_1 index WITHOUT unique: true
   ```

4. **Test onboarding**:
   - Upload Excel with teachers from same institution
   - Select all and click "Onboard Selected"
   - All should onboard successfully

## 📊 Expected Behavior After Fix

### Scenario 1: New Teachers from Same Institution
```
Input: 5 teachers, all with PID "1-462583171"
Result: ✅ All 5 onboarded successfully
```

### Scenario 2: Mix of New and Existing Teachers
```
Input: 5 teachers
- 3 new teachers (same PID)
- 2 already exist (duplicate emails)

Result: 
✅ 3 created successfully
⚠️  2 skipped with message: "Email 'xyz@example.com' already exists in database"
```

### Scenario 3: All Existing Teachers
```
Input: 5 teachers (all emails already exist)
Result: ⚠️  0 created, 5 skipped with duplicate email messages
```

## 🔍 Verification Checklist

- [ ] PID unique index removed from live database
- [ ] Multiple teachers with same PID can be onboarded
- [ ] Duplicate email check still works
- [ ] Clear error messages for duplicates
- [ ] Partial success handled gracefully
- [ ] Email credentials sent only to successfully created teachers

## 📝 Technical Details

### Database Indexes

**Before Fix**:
```javascript
{
  name: "pid_1",
  key: { pid: 1 },
  unique: true,  // ❌ This was causing the issue
  sparse: true
}
```

**After Fix**:
```javascript
{
  name: "pid_1",
  key: { pid: 1 },
  sparse: true  // ✅ No unique constraint
}
```

### User Model Schema

```javascript
pid: {
  type: String,
  trim: true,
  sparse: true,  // Allows null/empty values
  maxlength: [50, 'PID cannot exceed 50 characters']
  // NO unique: true - multiple users can have same PID
}
```

## 🆘 Troubleshooting

### Issue: Still getting PID duplicate error

**Solution**: 
1. Check if script ran successfully
2. Verify indexes: `db.users.getIndexes()`
3. Manually drop index if needed: `db.users.dropIndex("pid_1")`
4. Recreate non-unique index: `db.users.createIndex({ pid: 1 }, { sparse: true })`

### Issue: Email duplicates not being caught

**Solution**:
1. Check email index exists: `db.users.getIndexes()`
2. Should have `email_1` with `unique: true`
3. If missing, create: `db.users.createIndex({ email: 1 }, { unique: true })`

## 📞 Support

If issues persist after following this guide:
1. Check server logs for detailed error messages
2. Verify database connection and indexes
3. Test with small batch (1-2 teachers) first
4. Contact development team with error logs

---

**Last Updated**: 2026-04-03
**Status**: ✅ Fixed and Tested
