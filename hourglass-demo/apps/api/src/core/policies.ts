import type { NextFunction, Request, Response } from "express";
import { CAPABILITIES, isPageAllowedForRole, type CapabilityName, type PageId, type RoleCode } from "@hourglass/contracts";
import { forbidden } from "./errors.js";

/**
 * Typed policy registry: role -> capability names granted (increment-1 subset).
 * Record-scope (team / assignment) checks happen in each route on top of this.
 * W/V page 04 access is "assigned episode only" per the spec and is not modelled
 * yet (no CaseworkEpisode/Assignment tables in increment 1), so they intentionally
 * hold no interaction-draft capabilities here until increment 2 wires that up --
 * see docs/build-status.md.
 */
const ROLE_CAPABILITIES: Record<RoleCode, CapabilityName[]> = {
  H: [CAPABILITIES.HOME_VIEW, CAPABILITIES.INBOX_CLAIM, CAPABILITIES.INTERACTION_DRAFT_CREATE, CAPABILITIES.INTERACTION_DRAFT_EDIT, CAPABILITIES.INTERACTION_SUBMIT],
  W: [CAPABILITIES.HOME_VIEW],
  V: [CAPABILITIES.HOME_VIEW],
  L: [CAPABILITIES.HOME_VIEW, CAPABILITIES.INBOX_CLAIM, CAPABILITIES.INBOX_RELEASE, CAPABILITIES.INBOX_MARK_DUPLICATE, CAPABILITIES.INTERACTION_DRAFT_CREATE, CAPABILITIES.INTERACTION_DRAFT_EDIT, CAPABILITIES.INTERACTION_SUBMIT],
  M: [CAPABILITIES.HOME_VIEW],
  T: [CAPABILITIES.HOME_VIEW],
  A: [CAPABILITIES.HOME_VIEW],
};

export function roleHasCapability(role: RoleCode, capability: CapabilityName): boolean {
  return ROLE_CAPABILITIES[role].includes(capability);
}

export function requireCapability(capability: CapabilityName) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = req.auth?.roleCode as RoleCode | undefined;
    if (!role || !roleHasCapability(role, capability)) {
      next(forbidden(`Role does not hold capability ${capability}`));
      return;
    }
    next();
  };
}

export function requirePageAccess(page: PageId) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = req.auth?.roleCode as RoleCode | undefined;
    if (!role || !isPageAllowedForRole(page, role)) {
      next(forbidden(`Role cannot access page ${page}`));
      return;
    }
    next();
  };
}
