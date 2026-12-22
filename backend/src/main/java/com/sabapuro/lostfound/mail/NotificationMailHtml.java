package com.sabapuro.lostfound.mail;

import org.jspecify.annotations.Nullable;
import org.springframework.web.util.HtmlUtils;

/** Renders the same text content with inline styles for email clients. */
final class NotificationMailHtml {
    private NotificationMailHtml() {}

    static String render(String text, @Nullable String photoContentId) {
        StringBuilder content = new StringBuilder();
        boolean inTable = false;
        for (String line : text.split("\n")) {
            if (line.startsWith("　　")) {
                String value = line.substring(2);
                int separator = value.indexOf('：');
                if (separator < 0) {
                    if (inTable) content.append("</table>");
                    content.append("<h2 style=\"margin:28px 0 12px;color:#173b63;font-size:18px;line-height:1.5;\">")
                            .append(escape(value)).append("</h2>")
                            .append("<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"width:100%;border-collapse:collapse;border:1px solid #dbe3ed;\">");
                    inTable = true;
                } else {
                    content.append("<tr><th scope=\"row\" align=\"left\" valign=\"top\" style=\"width:36%;padding:14px 12px;background:#f1f5f9;border-bottom:1px solid #dbe3ed;color:#40536a;font-size:14px;font-weight:600;\">")
                            .append(escape(value.substring(0, separator)))
                            .append("</th><td valign=\"top\" style=\"padding:14px 12px;border-bottom:1px solid #dbe3ed;font-size:15px;word-break:break-word;\">")
                            .append(escape(value.substring(separator + 1))).append("</td></tr>");
                }
            } else if (!line.isBlank()) {
                if (inTable) { content.append("</table>"); inTable = false; }
                String style = line.startsWith("類似物の確認")
                        ? "margin:24px 0 12px;padding:16px;background:#eef4fa;border-left:4px solid #275d8c;color:#173b63;font-weight:600;"
                        : "margin:0 0 16px;";
                content.append("<p style=\"").append(style).append("\">")
                        .append(escape(line)).append("</p>");
            }
        }
        if (inTable) content.append("</table>");
        if (photoContentId != null) {
            content.append("<p style=\"margin:20px 0 0;\"><img src=\"cid:")
                    .append(escape(photoContentId))
                    .append("\" alt=\"類似する拾得物の写真\" width=\"520\" ")
                    .append("style=\"display:block;width:100%;max-width:520px;height:auto;\"></p>");
        }
        return """
                <!doctype html>
                <html lang="ja">
                <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>似た拾得物が登録されました</title></head>
                <body style="margin:0;padding:0;background:#f3f5f8;color:#263445;font-family:'Yu Gothic',Meiryo,Arial,sans-serif;font-size:15px;line-height:1.8;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3f5f8"><tr><td align="center" style="padding:24px 12px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #dbe3ed;">
                <tr><td bgcolor="#173b63" style="padding:22px 24px;color:#ffffff;">
                <p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#dce8f4;">拾得物管理システム</p>
                <h1 style="margin:0;font-size:22px;font-weight:600;line-height:1.5;">似た拾得物が登録されました</h1>
                </td></tr><tr><td style="padding:24px;">
                """ + content + """
                </td></tr></table>
                </td></tr></table>
                </body></html>
                """;
    }

    private static String escape(String value) {
        return HtmlUtils.htmlEscape(value, "UTF-8");
    }
}
