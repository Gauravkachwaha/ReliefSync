import { useMutation } from "@tanstack/react-query";
import { api } from "../../services/api";

export function useRegisterNgo() {
  return useMutation({
    mutationFn: ({ ngo, admin }) => api.auth.registerNgo(ngo, admin),
  });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: ({ email }) => api.auth.forgotPassword(email) });
}

export function useResetPassword() {
  return useMutation({ mutationFn: ({ token, password }) => api.auth.resetPassword(token, password) });
}

export function useVerifyEmail() {
  return useMutation({ mutationFn: ({ token }) => api.auth.verifyEmail(token) });
}

export function useSendVerification() {
  return useMutation({ mutationFn: () => api.auth.sendVerification() });
}
