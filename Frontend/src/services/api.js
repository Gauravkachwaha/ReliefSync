const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

let refreshRequest = null;

const clearSession = () => {
  localStorage.removeItem("reliefsync_token");
  localStorage.removeItem("reliefsync_user");
  window.dispatchEvent(new Event("reliefsync:logout"));
};

const refreshAccessToken = async () => {
  if (!refreshRequest) {
    refreshRequest = globalThis.fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.data?.token) throw new Error("Session expired");
      localStorage.setItem("reliefsync_token", data.data.token);
      if (data.data.user) {
        localStorage.setItem("reliefsync_user", JSON.stringify(data.data.user));
      }
      return data.data.token;
    }).finally(() => {
      refreshRequest = null;
    });
  }
  return refreshRequest;
};

const apiFetch = async (url, options = {}) => {
  const requestOptions = { ...options, credentials: "include" };
  let response = await globalThis.fetch(url, requestOptions);

  const isAuthRequest = url.startsWith(`${API_URL}/auth/`);
  if (response.status !== 401 || isAuthRequest || !localStorage.getItem("reliefsync_token")) {
    return response;
  }

  try {
    const newToken = await refreshAccessToken();
    const retryHeaders = new Headers(requestOptions.headers || {});
    retryHeaders.set("Authorization", `Bearer ${newToken}`);
    response = await globalThis.fetch(url, { ...requestOptions, headers: retryHeaders });
  } catch {
    clearSession();
  }
  return response;
};

const getHeaders = () => {
  const token = localStorage.getItem("reliefsync_token");
  const headers = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

// Builds "?a=1&b=2" from an object, skipping empty values. Paginated list
// endpoints take page, limit and their own filters this way.
export const toQuery = (params = {}) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

// Thrown for every non-2xx API response. It is still an Error whose message is
// human-readable, so existing `err.message` handling keeps working. `code` is
// the stable backend error code and `errors` the field-level problems.
export class ApiError extends Error {
  constructor(message, { status, code, errors } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = Array.isArray(errors) ? errors : [];
  }

  // { "admin.password": "Password must be at least 8 characters", ... }
  get fieldErrors() {
    const map = {};
    for (const item of this.errors) {
      if (item?.path && !(item.path in map)) map[item.path] = item.message;
    }
    return map;
  }
}

// Field errors from any caught error (empty object for non-API errors).
export const getFieldErrors = (error) => (error instanceof ApiError ? error.fieldErrors : {});

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data.message || `Request failed with status ${response.status}`, {
      status: response.status,
      code: data.code,
      errors: data.errors,
    });
  }
  return data;
};

export const api = {
  // Authentication
  auth: {
    login: async (email, password) => {
      const res = await apiFetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: getHeaders(),
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const responseData = await handleResponse(res);
      if (responseData.success && responseData.data?.token) {
        localStorage.setItem("reliefsync_token", responseData.data.token);
        localStorage.setItem("reliefsync_user", JSON.stringify(responseData.data.user || responseData.data));
      }
      return responseData;
    },
    registerNgo: async (ngo, admin) => {
      const res = await apiFetch(`${API_URL}/auth/register-ngo`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ ngo, admin }),
      });
      const responseData = await handleResponse(res);
      if (responseData.success && responseData.data?.token) {
        localStorage.setItem("reliefsync_token", responseData.data.token);
        localStorage.setItem("reliefsync_user", JSON.stringify(responseData.data.admin));
      }
      return responseData;
    },
    forgotPassword: async (email) => {
      const res = await apiFetch(`${API_URL}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      return handleResponse(res);
    },
    resetPassword: async (token, password) => {
      const res = await apiFetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      return handleResponse(res);
    },
    verifyEmail: async (token) => {
      const res = await apiFetch(`${API_URL}/auth/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      return handleResponse(res);
    },
    sendVerification: async () => {
      const res = await apiFetch(`${API_URL}/auth/send-verification`, {
        method: "POST",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    logout: async () => {
      try {
        await globalThis.fetch(`${API_URL}/auth/logout`, {
          method: "POST",
          credentials: "include",
        });
      } finally {
        clearSession();
      }
    },
    getCurrentUser: () => {
      try {
        return JSON.parse(localStorage.getItem("reliefsync_user"));
      } catch {
        return null;
      }
    },
    getToken: () => {
      return localStorage.getItem("reliefsync_token");
    }
  },

  // Public Complaints
  public: {
    // coords is optional { latitude, longitude, accuracyM }, sent only with the person's consent.
    submitComplaint: async (text, locationHint, sourceType = "TEXT", coords = null) => {
      const res = await apiFetch(`${API_URL}/public/complaints`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          locationHint,
          sourceType,
          ...(coords && { latitude: coords.latitude, longitude: coords.longitude, locationAccuracyM: coords.accuracyM }),
        }),
      });
      return handleResponse(res);
    },
    trackComplaint: async (complaintId, token) => {
      const res = await apiFetch(`${API_URL}/public/complaints/${encodeURIComponent(complaintId)}`, {
        method: "GET",
        // Sent as a header so the private token never appears in a URL.
        headers: { "Content-Type": "application/json", "X-Tracking-Token": token },
      });
      return handleResponse(res);
    },
    getNgos: async () => {
      const res = await apiFetch(`${API_URL}/public/ngos`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      return handleResponse(res);
    },
    submitClarification: async (complaintId, token, additionalText, locationHint) => {
      const res = await apiFetch(`${API_URL}/public/complaints/${encodeURIComponent(complaintId)}/clarify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, additionalText, locationHint }),
      });
      return handleResponse(res);
    },
    submitFeedback: async (complaintId, token, rating, comments) => {
      const res = await apiFetch(`${API_URL}/public/complaints/${complaintId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, rating, comments }),
      });
      return handleResponse(res);
    }
  },

  // Live events (server-sent). Returns the raw streaming response; the token is
  // sent as a header, which EventSource cannot do, and a 401 refreshes once.
  events: {
    openStream: async (signal) => {
      const res = await apiFetch(`${API_URL}/events/stream`, {
        method: "GET",
        headers: { ...getHeaders(), Accept: "text/event-stream" },
        signal,
      });
      if (!res.ok || !res.body) throw new ApiError(`Event stream unavailable (${res.status})`, { status: res.status });
      return res;
    },
  },

  // NGO Management
  ngo: {
    getProfile: async () => {
      const res = await apiFetch(`${API_URL}/ngo/me`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    updateProfile: async (profileData) => {
      const res = await apiFetch(`${API_URL}/ngo/me`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify(profileData),
      });
      return handleResponse(res);
    },
    getCaseOffers: async (status = "PENDING") => {
      const res = await apiFetch(`${API_URL}/ngo/case-offers?status=${status}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    respondToCaseOffer: async (offerId, decision) => {
      const res = await apiFetch(`${API_URL}/ngo/case-offers/${offerId}/respond`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ decision }),
      });
      return handleResponse(res);
    },
    sendAssistantMessage: async (message, conversationId) => {
      const body = conversationId ? { message, conversationId } : { message };
      const res = await apiFetch(`${API_URL}/ngo/assistant/messages`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(body),
      });
      return handleResponse(res);
    },
  },

  // Volunteers Management (NGO Admin)
  volunteers: {
    list: async (params) => {
      const res = await apiFetch(`${API_URL}/volunteers${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getById: async (id) => {
      const res = await apiFetch(`${API_URL}/volunteers/${id}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    create: async (volunteerData) => {
      const res = await apiFetch(`${API_URL}/volunteers`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(volunteerData),
      });
      return handleResponse(res);
    },
    update: async (id, volunteerData) => {
      const res = await apiFetch(`${API_URL}/volunteers/${id}`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify(volunteerData),
      });
      return handleResponse(res);
    },
    createLoginAccount: async (id, password) => {
      const res = await apiFetch(`${API_URL}/volunteers/${id}/account`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ password }),
      });
      return handleResponse(res);
    },
    // For Volunteer's own actions
    getMyProfile: async () => {
      const res = await apiFetch(`${API_URL}/volunteers/me`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    updateMyAvailability: async (availability) => {
      const res = await apiFetch(`${API_URL}/volunteers/me/availability`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ availability }),
      });
      return handleResponse(res);
    },
    // sms: true records consent to SMS alerts, false withdraws it.
    updateMyNotificationPreferences: async (sms) => {
      const res = await apiFetch(`${API_URL}/volunteers/me/notification-preferences`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ sms }),
      });
      return handleResponse(res);
    }
  },

  // Volunteer Offers (For both NGO and Volunteer)
  volunteerOffers: {
    getNgoOffers: async (status = "PENDING") => {
      const res = await apiFetch(`${API_URL}/volunteer-offers/ngo?status=${status}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getMyOffers: async (status = "PENDING") => {
      const res = await apiFetch(`${API_URL}/volunteer-offers/me?status=${status}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    respondToOffer: async (offerId, decision) => {
      const res = await apiFetch(`${API_URL}/volunteer-offers/${offerId}/respond`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ decision }),
      });
      return handleResponse(res);
    }
  },

  // Matching recommendations
  matching: {
    getRecommendations: async (needId) => {
      const res = await apiFetch(`${API_URL}/matching/needs/${needId}/recommendations`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    }
  },

  // Assignments
  assignments: {
    create: async (needId, volunteerId) => {
      const res = await apiFetch(`${API_URL}/assignments`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ needId, volunteerId }),
      });
      return handleResponse(res);
    },
    list: async (params) => {
      const res = await apiFetch(`${API_URL}/assignments${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    updateStatus: async (id, status, notes) => {
      const res = await apiFetch(`${API_URL}/assignments/${id}/status`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({ status, notes }),
      });
      return handleResponse(res);
    },
    // For Volunteer's own assignments
    getMyAssignments: async () => {
      const res = await apiFetch(`${API_URL}/volunteer-assignments/me`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    updateMyAssignmentProgress: async (assignmentId, status, notes) => {
      const res = await apiFetch(`${API_URL}/volunteer-assignments/${assignmentId}/progress`, {
        method: "PATCH",
        headers: getHeaders(),
        // The backend field is `message`; `notes` was silently ignored.
        body: JSON.stringify({ status, message: notes }),
      });
      return handleResponse(res);
    }
  },

  // Needs (NGO Claimed Complaints)
  needs: {
    list: async (params) => {
      const res = await apiFetch(`${API_URL}/needs${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getById: async (id) => {
      const res = await apiFetch(`${API_URL}/needs/${id}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    }
  },

  // Reports
  reports: {
    list: async (params) => {
      const res = await apiFetch(`${API_URL}/reports${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getById: async (id) => {
      const res = await apiFetch(`${API_URL}/reports/${id}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    submitText: async (title, content) => {
      const res = await apiFetch(`${API_URL}/reports/text`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ title, text: content }),
      });
      return handleResponse(res);
    },
    submitPdf: async (title, file) => {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("pdf", file);
      
      const token = localStorage.getItem("reliefsync_token");
      const headers = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      
      const res = await apiFetch(`${API_URL}/reports/pdf`, {
        method: "POST",
        headers,
        body: formData,
      });
      return handleResponse(res);
    }
  },

  // Dashboard Overview
  dashboard: {
    getOverview: async () => {
      const res = await apiFetch(`${API_URL}/dashboard/overview`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getOperations: async (params) => {
      const res = await apiFetch(`${API_URL}/dashboard/operations${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getCriticalNeeds: async () => {
      const res = await apiFetch(`${API_URL}/dashboard/critical-needs`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getActiveAssignments: async () => {
      const res = await apiFetch(`${API_URL}/dashboard/active-assignments`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getVolunteerStats: async () => {
      const res = await apiFetch(`${API_URL}/dashboard/volunteer-stats`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    }
  },
  
  // Super Admin Management
  superAdmin: {
    getNgoVerificationQueue: async (status = "PENDING", params) => {
      const res = await apiFetch(`${API_URL}/super-admin/ngos${toQuery({ status, ...params })}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    updateNgoVerification: async (ngoId, verificationStatus) => {
      const res = await apiFetch(`${API_URL}/super-admin/ngos/${ngoId}/verification`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ verificationStatus }),
      });
      return handleResponse(res);
    },
    getSpamReviewQueue: async (params) => {
      const res = await apiFetch(`${API_URL}/super-admin/spam-queue${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    resolveSpamReview: async (complaintId, decision) => {
      const res = await apiFetch(`${API_URL}/super-admin/spam-queue/${complaintId}/decision`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ decision }),
      });
      return handleResponse(res);
    },
    correctClassification: async (complaintId, body) => {
      const res = await apiFetch(`${API_URL}/super-admin/complaints/${complaintId}/classification`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify(body),
      });
      return handleResponse(res);
    },
    getEscalations: async (status = "OPEN", params) => {
      const res = await apiFetch(`${API_URL}/super-admin/escalations${toQuery({ status, ...params })}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    resolveEscalation: async (escalationId, resolvedNote) => {
      const res = await apiFetch(`${API_URL}/super-admin/escalations/${escalationId}/resolve`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ resolvedNote }),
      });
      return handleResponse(res);
    },
    getAgentProposals: async (escalationId) => {
      const res = await apiFetch(`${API_URL}/super-admin/escalations/${escalationId}/agent-proposals`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    runAgentTriage: async (escalationId) => {
      const res = await apiFetch(`${API_URL}/super-admin/escalations/${escalationId}/agent-proposals`, {
        method: "POST",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    decideAgentProposal: async (escalationId, proposalId, decision, note) => {
      const res = await apiFetch(`${API_URL}/super-admin/escalations/${escalationId}/agent-proposals/${proposalId}`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({ decision, note }),
      });
      return handleResponse(res);
    },
    getAuditLogs: async (params) => {
      const res = await apiFetch(`${API_URL}/super-admin/audit-logs${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getAnalytics: async () => {
      const res = await apiFetch(`${API_URL}/super-admin/analytics`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getOperations: async (params) => {
      const res = await apiFetch(`${API_URL}/super-admin/operations${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getModelHealth: async (limit) => {
      const res = await apiFetch(`${API_URL}/super-admin/model-health${toQuery({ limit })}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getSituationReports: async (page = 1) => {
      const res = await apiFetch(`${API_URL}/super-admin/sitreps${toQuery({ page })}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getSituationReport: async (id) => {
      const res = await apiFetch(`${API_URL}/super-admin/sitreps/${encodeURIComponent(id)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    generateSituationReport: async () => {
      const res = await apiFetch(`${API_URL}/super-admin/sitreps`, {
        method: "POST",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getAiMetrics: async (params) => {
      const res = await apiFetch(`${API_URL}/super-admin/ai-metrics${toQuery(params)}`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getSystemHealth: async () => {
      const res = await apiFetch(`${API_URL}/super-admin/system-health`, {
        method: "GET",
        headers: getHeaders(),
      });
      return handleResponse(res);
    }
  }
};
