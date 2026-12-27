cask "justpaper" do
  version "0.3.2"
  sha256 "002e16c92637a9a1b52a99c1ee8e806c45e956fdac8ece99b7f9b3db093aedb9"

  url "https://github.com/frankhildebrandt/JustPaper/releases/download/v#{version}/JustPaper_#{version}_aarch64.dmg",
      verified: "github.com/frankhildebrandt/JustPaper/"
  name "JustPaper"
  desc "Text editor on a sheet of paper"
  homepage "https://github.com/frankhildebrandt/JustPaper"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on macos: ">= :high_sierra"
  depends_on arch: :arm64

  app "JustPaper.app"
  binary "#{appdir}/JustPaper.app/Contents/MacOS/justpaper"

  uninstall quit: "com.justpaper.app"

  zap trash: [
    "~/.justpaper",
    "~/Library/Application Support/com.justpaper.app",
    "~/Library/Caches/com.justpaper.app",
    "~/Library/Preferences/com.justpaper.app.plist",
    "~/Library/WebKit/com.justpaper.app",
  ]
end
