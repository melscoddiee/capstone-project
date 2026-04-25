import adminEn from "./en/admin"
import authEn from "./en/auth"
import commonEn from "./en/common"
import routeOptimizationEn from "./en/routeOptimization"
import adminId from "./id/admin"
import authId from "./id/auth"
import commonId from "./id/common"
import routeOptimizationId from "./id/routeOptimization"

export const LOCALE_MESSAGES = {
  en: {
    ...commonEn,
    ...authEn,
    ...adminEn,
    ...routeOptimizationEn,
  },
  id: {
    ...commonId,
    ...authId,
    ...adminId,
    ...routeOptimizationId,
  },
}
