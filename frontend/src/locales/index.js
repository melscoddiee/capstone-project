import adminEn from "./en/admin"
import authEn from "./en/auth"
import commonEn from "./en/common"
import customerEn from "./en/customer"
import routeOptimizationEn from "./en/routeOptimization"
import vendorEn from "./en/vendor"
import adminId from "./id/admin"
import authId from "./id/auth"
import commonId from "./id/common"
import customerId from "./id/customer"
import routeOptimizationId from "./id/routeOptimization"
import vendorId from "./id/vendor"

export const LOCALE_MESSAGES = {
  en: {
    ...commonEn,
    ...authEn,
    ...adminEn,
    ...customerEn,
    ...vendorEn,
    ...routeOptimizationEn,
  },
  id: {
    ...commonId,
    ...authId,
    ...adminId,
    ...customerId,
    ...vendorId,
    ...routeOptimizationId,
  },
}
