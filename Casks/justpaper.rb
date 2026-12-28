cask "justpaper" do
  version "0.4.0"
  sha256 "c5c37b015f2c73fbf83811ff53c8aa18363a559826c7f7de4b02bc457eb9a011"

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
  depends_on macos: :big_sur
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
