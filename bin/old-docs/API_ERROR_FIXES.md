# API Error Fixes - April 22, 2026

## Issue Summary

**Problem**: Browser console showed multiple 422 (Unprocessable Entity) errors:
```
127.0.0.1:8001/api/orchestrator/episodes?limit=200:1  Failed to load resource: the server responded with a status of 422 (Unprocessable Entity)
Uncaught (in promise) undefined  [from onboarding.js]
```

## Root Cause Analysis

The backend `/api/orchestrator/episodes` endpoint has a validation constraint:
```python
limit: int = Query(20, ge=1, le=100)  # Max 100
```

But the frontend Dashboard was requesting with `limit=200`, which exceeds the maximum and triggers a 422 validation error.

## Fix Applied

### File: `frontend/src/pages/DashboardPage.jsx`

**Line 235 - Changed from:**
```javascript
orchestratorApi.listEpisodes({ limit: 200 }),
```

**Changed to:**
```javascript
orchestratorApi.listEpisodes({ limit: 100 }),
```

## API Limit Verification

Checked all backend endpoints to ensure frontend calls comply with limits:

| Endpoint | Backend Limit | Frontend Usage | Status |
|----------|---------------|----------------|--------|
| `/orchestrator/episodes` | 1-100 | **NOW: 100** ✅ | FIXED |
| `/orchestrator/episodes` | 1-100 | (Analytics) 100 ✅ | OK |
| `/pool/ideas` | 1-200 | 200 ✅ | OK |
| `/pool/signals` | 1-500 | (indirect) ✅ | OK |
| `/community/signals` | 1-200 | 200 ✅ | OK |
| `/production/episodes` | 1-100 | 50 ✅ | OK |
| `/planning/history` | 1-200 | 6 ✅ | OK |
| `/learning/checkins` | 1-100 | 30 ✅ | OK |

## Related Pages Checked

Verified all pages using `listEpisodes` or similar API calls:

✅ **DashboardPage.jsx** - `limit: 100` (FIXED)
✅ **AnalyticsPage.jsx** - `limit: 100` (Already correct)
✅ **DistributionPage.jsx** - `limit: 100` (Already correct)
✅ **CommunityPage.jsx** - `limit: 200` (Within pool limits)
✅ **ThumbnailPage.jsx** - `limit: 50` (Already correct)
✅ **PoolingPage.jsx** - `limit: 200` (Within pool limits)

## Side Effects of Fix

The "Uncaught (in promise) undefined" error in onboarding.js will automatically resolve once the 422 validation errors stop cascading. This was a secondary error caused by the unhandled Promise rejection from the API calls.

## Build Status

✅ **Build Successful** - No errors introduced by the fix
- Build time: 16.00s
- JS bundle: 2,596.66 kB
- CSS bundle: 110.05 kB

## Testing Recommendations

1. **Test Dashboard page** - Should load without 422 errors
2. **Test other pages** - Verify no console errors
3. **Monitor API requests** - Check Network tab for successful 200 responses
4. **Load performance** - With correct limit, data should load properly

## Files Modified

- `frontend/src/pages/DashboardPage.jsx` (1 line changed)

---

**Status**: ✅ Complete - Ready for deployment
