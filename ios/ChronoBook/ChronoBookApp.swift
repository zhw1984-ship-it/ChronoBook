import SwiftUI
import WebKit

// 线上移动端入口；域名备案通过后可切换为 https://zhangsw.com.cn/chronobook/
private let kStartURL = URL(string: "http://123.56.158.122/chronobook/")!
private let kBackgroundColor = UIColor(red: 0.05, green: 0.05, blue: 0.06, alpha: 1)
private let kAttachmentExtensions: Set<String> = ["zip", "exe", "command", "bat", "txt"]

@main
struct ChronoBookApp: App {
    var body: some Scene {
        WindowGroup {
            WebRootView()
        }
    }
}

final class WebModel: ObservableObject {
    @Published var loadFailed = false
    weak var webView: WKWebView?

    func retry() {
        loadFailed = false
        webView?.load(URLRequest(url: kStartURL))
    }
}

struct WebRootView: View {
    @StateObject private var model = WebModel()

    var body: some View {
        ZStack {
            Color(uiColor: kBackgroundColor)
                .ignoresSafeArea()
            WebContainer(model: model)
            if model.loadFailed {
                VStack(spacing: 14) {
                    Image(systemName: "wifi.exclamationmark")
                        .font(.system(size: 44))
                        .foregroundColor(.orange)
                    Text("无法连接到时光手帐")
                        .font(.headline)
                        .foregroundColor(.white)
                    Text("请检查网络后重试")
                        .font(.subheadline)
                        .foregroundColor(.gray)
                    Button("重新加载") {
                        model.retry()
                    }
                    .padding(.horizontal, 24)
                    .padding(.vertical, 10)
                    .background(Color(red: 0.85, green: 0.68, blue: 0.30))
                    .foregroundColor(.black)
                    .cornerRadius(8)
                    .padding(.top, 6)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(uiColor: kBackgroundColor).ignoresSafeArea())
            }
        }
        .preferredColorScheme(.dark)
    }
}

struct WebContainer: UIViewRepresentable {
    let model: WebModel

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = kBackgroundColor
        webView.scrollView.backgroundColor = kBackgroundColor
        model.webView = webView
        webView.load(URLRequest(url: kStartURL))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    func makeCoordinator() -> Coordinator {
        Coordinator(model: model)
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        private let model: WebModel

        init(model: WebModel) {
            self.model = model
        }

        // 站外链接与安装包等附件交给系统 Safari 打开/下载
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }
            let isLinkTap = navigationAction.navigationType == .linkActivated
            let isSameHost = url.host == kStartURL.host
            let isAttachment = kAttachmentExtensions.contains(url.pathExtension.lowercased())
            if isLinkTap && url.scheme != "about" && (!isSameHost || isAttachment) {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        // target="_blank" 等新窗口请求：站内链接在当前 WebView 打开，站外链接交给系统
        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = navigationAction.request.url {
                if url.host == kStartURL.host {
                    webView.load(URLRequest(url: url))
                } else {
                    UIApplication.shared.open(url)
                }
            }
            return nil
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            model.loadFailed = false
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            handleFailure(error)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            handleFailure(error)
        }

        private func handleFailure(_ error: Error) {
            if (error as NSError).code == NSURLErrorCancelled {
                return
            }
            model.loadFailed = true
        }
    }
}
