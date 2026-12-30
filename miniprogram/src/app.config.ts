export default defineAppConfig({
  pages: [
    "pages/login/index",
    "pages/register/index",
    "pages/forgot-password/index",
    "pages/terms/index",
    "pages/privacy/index",
    "pages/home/index",
    "pages/new/index",
    "pages/new-mode/index",
    "pages/daily-ledger/index",
    "pages/edit/index",
    "pages/ledger/index",
    "pages/ledger-add/index",
    "pages/raids/index",
    "pages/characters/index",
    "pages/achievements/index",
    "pages/stats/index",
    "pages/categories/index",
    "pages/me/index",
  ],
  subPackages: [
    {
      root: "pkgLucky",
      pages: [
        "pages/lucky/index",
        "pages/lucky-loading/index",
        "pages/lucky-result/index",
      ],
    },
  ],
  window: {
    backgroundTextStyle: "light",
    navigationBarBackgroundColor: "#050505",
    navigationBarTitleText: "时光手帐",
    navigationBarTextStyle: "white",
    backgroundColor: "#050505",
  },
});
