# What's new in 2.1.1

Paste each block into that language's Chrome Web Store description, above the 2.1.0 section.

## English

```
NEW IN 2.1.1
• Works on Gemini's redesigned page, which Google is rolling out step by step.
• The "Gemini layout changed" notice no longer appears without a reason.
• Buying Pro from the website: your plan is remembered when you sign in.
```

## Türkçe

```
2.1.1 İLE GELEN YENİLİKLER
• Google'ın kademeli olarak açtığı yeni Gemini sayfasında da çalışır.
• "Gemini'nin düzeni değişti" uyarısı artık boş yere çıkmaz.
• Pro'yu siteden alırken seçtiğin plan, giriş yaptığında hatırlanır.
```

## Español

```
NOVEDADES DE LA 2.1.1
• Funciona en la página rediseñada de Gemini, que Google está activando poco a poco.
• El aviso de que el diseño de Gemini ha cambiado ya no aparece sin motivo.
• Al comprar Pro en la web, tu plan se recuerda cuando inicias sesión.
```

## Deutsch

```
NEU IN 2.1.1
• Funktioniert auf der neu gestalteten Gemini-Seite, die Google schrittweise einführt.
• Der Hinweis auf ein geändertes Gemini-Layout erscheint nicht mehr grundlos.
• Beim Kauf von Pro auf der Website bleibt dein Plan nach der Anmeldung gespeichert.
```

## Português (Brasil)

```
NOVIDADES DA 2.1.1
• Funciona na página redesenhada do Gemini, que o Google está liberando aos poucos.
• O aviso de que o layout do Gemini mudou não aparece mais sem motivo.
• Ao comprar o Pro pelo site, seu plano é lembrado quando você faz login.
```

## Français

```
NOUVEAUTÉS DE LA 2.1.1
• Fonctionne sur la nouvelle page Gemini, que Google déploie progressivement.
• L'avis de changement de mise en page de Gemini n'apparaît plus sans raison.
• Lors de l'achat de Pro sur le site, votre offre est conservée après la connexion.
```

## 日本語

```
2.1.1 の新機能
• Google が段階的に公開している新しい Gemini のページに対応しました。
• Gemini のレイアウト変更のお知らせが、理由なく表示されることはなくなりました。
• サイトで Pro を購入する際、選んだプランがログイン後も引き継がれます。
```

## Details

- **Gemini's rewritten page.** Folders in the sidebar, the folder and bookmark buttons on chats, renames, deletes and the light or dark theme follow the new page. Google decides who gets it.
- **Layout notice.** No longer shown in narrow windows, on shared chats, in background tabs or while the sidebar is closed.
- **Buying from the website.** The sign-in page is translated into 7 languages, accepts email, and opens checkout for the chosen plan.
- **Trial ending.** The notice in the last 2 days has an "Upgrade to Pro" button.
- **Anonymous usage counts** for daily activity, prompts and bulk move. Turn them off in Settings.

---

# What's new in 2.1.0

Release notes for 2.1.0 (after 2.0.7). Paste the "Store / website" block into the Chrome Web Store description update or the gemfolders.com changelog; the "Details" section is for GitHub releases.

## Store / website (short)

```
What's new in Gemfolders
• Fixed: purchases now always unlock Pro correctly.
• New, simpler pricing: Lifetime $29.99 one-time, or Monthly $3.99.
• Try Pro free for 7 days when signed in.
• Privacy-friendly anonymous usage stats, with an opt-out in Settings.
• A notice if a Gemini layout change affects Gemfolders.
• Save prompts and insert them by typing / in the message box.
• Select several chats and move them at once (Pro).
• A short welcome dialog. No account needed to start.
• New languages: Português (Brasil), Français and 日本語.
```

## Details

### Fixes
- **Payments webhook fixed.** The Polar.sh webhook was rebuilt and checkouts are now linked to your account, so a completed purchase always unlocks Pro.

### Pricing and Pro
- **Simpler pricing.** Two options: **Lifetime $29.99** (one-time payment) or **Monthly $3.99**.
- **7-day free trial.** Signed-in users can try every Pro feature free for 7 days.

### Privacy
- **Anonymous usage analytics with an opt-out.** Gemfolders now sends anonymous feature usage counts and layout-breakage errors to PostHog (EU) to help us fix problems faster. It never sends chat content, chat titles, folder names, prompts or your email. Turn it off any time in **Settings → Share anonymous usage data**.

### Reliability
- **Gemini layout-change notice.** If Google changes Gemini's page in a way that breaks part of the integration, Gemfolders now tells you, instead of failing silently, while we ship a fix.

### Getting started
- **Welcome dialog** after install that explains the basics. You can continue without an account.
- **Prompt library.** Save prompts and insert them with `/` or Ctrl+Shift+P.
- **Bulk move (Pro).** Select several chats and move them together.
- **Better first-folder guidance** so new users find "Create folder" right away.

### Languages
- **Português (Brasil), Français, 日本語**.

### Coming
- **Microsoft Edge and Firefox** support is on the way.
