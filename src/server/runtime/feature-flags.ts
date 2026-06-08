export type FeatureFlags = {
  demoMode: boolean;
  developerStatus: boolean;
  publicLanding: boolean;
  mockActions: boolean;
  hideDemoDataFromAsk: boolean;
};

function enabled(value: string | undefined, defaultValue: boolean) {
  if (value === undefined) {
    return defaultValue;
  }

  return value.toLowerCase() === "true";
}

export function getFeatureFlags(): FeatureFlags {
  const isProduction = process.env.NODE_ENV === "production";
  const demoMode = enabled(process.env.ENABLE_DEMO_MODE, !isProduction);

  return {
    demoMode,
    developerStatus: enabled(process.env.ENABLE_DEVELOPER_STATUS, false),
    publicLanding: enabled(process.env.ENABLE_PUBLIC_LANDING, true),
    mockActions: enabled(process.env.ENABLE_MOCK_ACTIONS, true),
    hideDemoDataFromAsk: enabled(process.env.HIDE_DEMO_DATA_FROM_ASK, isProduction || !demoMode),
  };
}
