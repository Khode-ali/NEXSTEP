import { Plan } from "./types";

export interface Entitlements {
  maxActiveProjects: number;
  maxWorkspaces: number;
  aiRequestsPerMonth: number;
  maxFileMB: number;
  adaptiveRoadmap: boolean;
  advancedAnalytics: boolean;
}
export const ENTITLEMENTS: Record<Plan, Entitlements> = {
  free: { maxActiveProjects: 3, maxWorkspaces: 1, aiRequestsPerMonth: 20, maxFileMB: 10, adaptiveRoadmap: true, advancedAnalytics: false },
  pro: { maxActiveProjects: 50, maxWorkspaces: 5, aiRequestsPerMonth: 500, maxFileMB: 50, adaptiveRoadmap: true, advancedAnalytics: true },
  team: { maxActiveProjects: 200, maxWorkspaces: 25, aiRequestsPerMonth: 2000, maxFileMB: 100, adaptiveRoadmap: true, advancedAnalytics: true },
};
export const PLAN_INFO: Record<Plan, { name: string; priceLabel: string; features: string[] }> = {
  free: { name: "Free", priceLabel: "$0", features: ["3 active projects", "Goal decomposer (template planner + limited AI)", "Deliverables & proof of progress", "Basic analytics"] },
  pro: { name: "Pro", priceLabel: "Billing not configured", features: ["50 active projects", "Advanced AI intelligence", "Adaptive roadmap", "Advanced analytics", "Larger file limits (50 MB)"] },
  team: { name: "Team", priceLabel: "Billing not configured", features: ["Shared workspaces & roles", "200 active projects", "Team permissions", "100 MB files"] },
};
