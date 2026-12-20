# KaporaLink

Freelancer ve küçük ajanslar için Stellar Testnet üzerinde kapora ve kalan ödeme takibi. Müşteri, tek bağlantıda iki ödeme adımını ve zincirde doğrulanan işlem makbuzlarını görür.

[English quick start](#english-quick-start) · [Hackathon demo video and guide](docs/submission.md)

**Doğrulanan Sandbox demosu:** Fystack API’sinden alınan Stellar Testnet cüzdanına [0,30 XLM kapora](https://stellar.expert/explorer/testnet/tx/4f987dc5b14fed3376258064adfb5864f7181b2a43fd9c68948d7a39544b86b0) ve [0,70 XLM kalan ödeme](https://stellar.expert/explorer/testnet/tx/0ba0041c74fc7e8fe5b1d3008930a6910304b9c1aa24fbb9c38d8236267bf8a5) ulaştı. İki işlem Fystack Sandbox’ta onaylandı ve tahsilat kapandı.

## Yerel önizleme

Node.js 22.15 veya daha yeni bir sürüm gerekir.

```powershell
npm install
npm run build
npm start
```

[Karşılama sayfasını](http://127.0.0.1:4173) açın ve **Connect your wallet** düğmesine basın. Masaüstü tarayıcıdaki [Varial (Freighter)](https://varialwallet.com/) eklentisinde Stellar Testnet ağına geçip giriş mesajını imzalayın. Her cüzdan yalnızca kendisine ait tahsilatları görür. Yeni bağlantılar, bağlanan cüzdana ödeme alır. XLM için hesap Stellar Testnet’te etkin olmalı. USDC için alıcı cüzdanda ayrıca test USDC trustline’ı gerekir.

[Sandbox demo panelinde](http://127.0.0.1:4173/panel/demo) örnek tahsilatı açın ve **Pay with sample wallet** düğmesine önce kapora, ardından kalan ödeme için basın. Sunucu Friendbot ile test XLM edinir ve iki ayrı Stellar Testnet işlemi gönderir. Her işlemden sonra Stellar Expert makbuzu görünür. Var olan Sandbox tahsilatları bu panelde kalır. Veriler `.data/kaporalink.sqlite` dosyasında saklanır.

## Fystack Sandbox ile USDC veya XLM

1. [Fystack Sandbox çalışma alanınızda](https://enterprise-sandbox.fystack.io/) bir cüzdan ve HMAC API anahtarı oluşturun. Dashboard’dan Stellar **Testnet** varlığının ID’sini ve cüzdan ID’sini kopyalayın. Sunucu resmî `@fystack/sdk` ile Sandbox’a bağlanır ve ilgili varlığın yatırma adresini API’den alır.
2. `.env.example` dosyasını `.env` olarak kopyalayın. `FYSTACK_API_KEY`, `FYSTACK_API_SECRET`, `FYSTACK_WALLET_ID`, `FYSTACK_STELLAR_ASSET_ID` ve `FYSTACK_ASSET` değerlerini girin. `FYSTACK_ASSET` için `USDC` veya `XLM` kullanın. Sandbox cüzdanını Stellar Testnet’te etkinleştirin. USDC için Fystack cüzdanında test USDC trustline’ını etkinleştirin. [Fystack testnet kılavuzu](https://docs.fystack.io/testnet-faucets)
3. Sunucuyu yeniden başlatıp **Sandbox demo panel** sayfasını açın. **Connection** ekranında **Check connection** düğmesine basın. Ardından **New payment link** ekranında **Fystack Sandbox** seçin. Kapora ve kalan ödeme için farklı Stellar memo değerleri oluşturulur.
4. Test varlıklarıyla fonlanmış bir Freighter cüzdanını **Testnet** ağına alın. Müşteri bağlantısındaki **Pay with Varial (Freighter)** düğmesini kullanın veya **Payment details** altındaki alıcı ve memo ile transferi gönderin. Her aşamadan sonra **Check for payments** düğmesi veya işlem kimliğiyle onayı doğrulayabilirsiniz. Açık Sandbox ödeme sayfası zincir kayıtlarını düzenli aralıklarla da kontrol eder.
5. Webhook kullanmak için Fystack’e HTTPS üzerinden ulaşılabilen `https://<uygulama>/api/fystack/webhook` adresini `deposit.confirmed` için kaydedin ve webhook doğrulama anahtarını `FYSTACK_WEBHOOK_PUBLIC_KEY` olarak ekleyin. Uygulama imzayı resmî SDK ile doğrular, işlem ayrıntılarını Stellar Testnet’ten alır, varlık, alıcı ve memo eşleşirse kaydı işler. Aynı zincir işleminin yeniden işlenmesi tahsilatı ikiye katlamaz.

### Sandbox jüri demosu

Sunucuyu `FYSTACK_ASSET=XLM` ile başlatın ve ikinci terminalde `npm run demo:sandbox` çalıştırın. Komut Sandbox API’sinden cüzdan adresini alır, yeni bir 1 XLM tahsilatı oluşturur, Friendbot ile fonlanmış bir örnek cüzdandan 0,30 XLM ve 0,70 XLM gönderir ve iki işlem makbuzunu yazdırır. Kesinti olursa komutun gösterdiği tahsilat kimliğiyle `npm run demo:sandbox -- <kimlik>` kullanın.

### Ağdan erişim

Varsayılan dinleme adresi `127.0.0.1`. Uygulamayı bir HTTPS ters proxy arkasında ağdan açmak için `HOST=0.0.0.0`, `COOKIE_SECURE=true` ve en az 24 karakterlik rastgele bir `ADMIN_TOKEN` ayarlayın. Bu anahtar Sandbox demo panelini korur. Kişisel panel tek kullanımlık Stellar imzası ve HttpOnly oturum çereziyle çalışır. Müşteri bağlantısı 24 rastgele onaltılık karakter içerir ve bağlantıyı alan kişi ödeme bilgilerini görebilir. Uygulama Stellar Testnet içindir.

### Teknik yapı

React, Vite, Express ve SQLite. Tutarlar 7 ondalık hane hassasiyetinde tam sayı olarak tutulur. Ödemeler aşama bazında toplanır. İmzalı Fystack bildirimi ve manuel kontrol aynı zincir doğrulama yolunu kullanır. `npm test` tahsilat kurallarını; `npm run build` üretim derlemesini kontrol eder.

Arayüz referansları: [21st Orbit Hero](https://21st.dev/@floodesign/components/orbit-cards-hero), [21st Invoice History Table](https://21st.dev/@ziegfiroyt/components/settings64) ve [Unslop, Damir Sokolovsky](https://x.com/heydamir).

## English quick start

KaporaLink gives freelancers one payment link for a project deposit and its final balance. Each milestone uses a distinct Stellar memo. The app matches confirmed payments by memo, receiving address and asset, then shows the remaining amount and explorer receipts.

1. With Node 22.15 or newer, run `npm ci`, `npm run build`, and `npm start`.
2. Open [the local app](http://127.0.0.1:4173) and choose **Connect your wallet** for a personal wallet panel. For a walkthrough without an extension, use the [Sandbox demo panel](http://127.0.0.1:4173/panel/demo). Its sample invoice demonstrates both steps with real Stellar Testnet XLM via Friendbot. Choose **Pay with sample wallet** once for each milestone.
3. For the sponsored track, copy `.env.example` to `.env` and enter credentials from the [Fystack Sandbox](https://enterprise-sandbox.fystack.io/). Use a Stellar Testnet XLM asset ID with `FYSTACK_ASSET=XLM` for the automated walkthrough, or use Testnet USDC with a configured trustline and a funded Freighter wallet. With the server restarted, run `npm run demo:sandbox` in another terminal for the XLM walkthrough.

The local preview uses its own Stellar wallet. The Sandbox walkthrough fetches a deposit address through Fystack's official SDK and makes both Testnet payments to that wallet. The app also supports Fystack's signed `deposit.confirmed` webhook. See the [submission guide](docs/submission.md) for the public verification links and demo steps.
