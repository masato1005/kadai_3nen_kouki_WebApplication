package com.sabapuro.lostfound.mail;

import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.mail.MailPreparationException;
import org.springframework.stereotype.Service;

import com.sabapuro.lostfound.dto.ColorOption;
import com.sabapuro.lostfound.managelostitem.SimilarData;

import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.MessagingException;

@Service
public class NotificationMailService {
    private final JavaMailSender sender;
    private final String from;
    private final String password;
    private final String recipientDomain;

    public NotificationMailService(JavaMailSender sender,
            @Value("${spring.mail.username:}") String from,
            @Value("${spring.mail.password:}") String password,
            @Value("${app.mail.recipient-domain:}") String recipientDomain) {
        this.sender = sender;
        this.from = from;
        this.password = password;
        this.recipientDomain = recipientDomain;
    }

    public void sendSimilarItem(SimilarData similarData, boolean isPublic, byte @Nullable [] thumbnail) {
        String studentId = similarData.getStudentId();
        if (from.isBlank() || password.isBlank() || recipientDomain.isBlank()) {
            throw new IllegalStateException("MAIL_USERNAME、MAIL_APP_PASSWORD、MAIL_RECIPIENT_DOMAINを設定してください");
        }
        if (studentId == null || !studentId.matches("[A-Za-z0-9]+")) {
            throw new IllegalArgumentException("学生IDが不正です");
        }
        if (!recipientDomain.matches("[A-Za-z0-9]+(?:[A-Za-z0-9.-]*[A-Za-z0-9])?")) {
            throw new IllegalArgumentException("通知先ドメインが不正です");
        }
        String to = studentId + "@" + recipientDomain;
        validateAddress(from);
        validateAddress(to);

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(to);
        message.setSubject("似た拾得物が登録されました");

        if (isPublic) {
            String searchingCategory = similarData.getSearchingItemCategory() == null
                    ? null
                    : similarData.getSearchingItemCategory().getName();

            String searchingSubcategory = similarData.getSearchingSubcategory() == null
                    ? null
                    : similarData.getSearchingSubcategory().getName();

            String similarCategory = similarData.getSimilarCategory() == null
                    ? null
                    : similarData.getSimilarCategory().getName();

            String similarSubcategory = similarData.getSimilarSubcategory() == null
                    ? null
                    : similarData.getSimilarSubcategory().getName();

            String searchingColors = joinColorNames(similarData.getSearchingColor());
            String similarColors = joinColorNames(similarData.getSimilarColor());

            StringBuilder body = new StringBuilder();
            body.append("あなたが登録した遺失物に類似したものが学生厚生に届けられました。\n\n");

            body.append("　　登録した遺失物\n");
            body.append("　　カテゴリ：")
                    .append(orUnregistered(searchingCategory)).append("\n");
            body.append("　　サブカテゴリ：")
                    .append(orUnregistered(searchingSubcategory)).append("\n");
            body.append("　　色：")
                    .append(orUnregistered(searchingColors)).append("\n\n");

            body.append("　　類似物\n");
            body.append("　　カテゴリ：")
                    .append(orUnregistered(similarCategory)).append("\n");

            if (similarSubcategory != null && !similarSubcategory.isBlank()) {
                body.append("　　サブカテゴリ：")
                        .append(similarSubcategory).append("\n");
            }

            if (!similarColors.isBlank()) {
                body.append("　　色：")
                        .append(similarColors).append("\n");
            }

            message.setText(body.toString());
        } else {
            message.setText("""
                    あなたが登録した遺失物に類似したものが学生厚生に届けられました。

                    届けられたものは非公開設定にされています。

                    類似物の確認は学生厚生の窓口まで
                    ＊電話とメールでの対応はしていません。
                    ＊実際に窓口まで足を運んでください
                    """);
        }

        try {
            var mimeMessage = sender.createMimeMessage();
            var helper = new MimeMessageHelper(mimeMessage, true, "UTF-8");
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(message.getSubject());
            boolean hasPhoto = isPublic && thumbnail != null && thumbnail.length > 0;
            String photoContentId = hasPhoto ? UUID.randomUUID() + "@" + recipientDomain : null;
            helper.setText(message.getText(), NotificationMailHtml.render(message.getText(), photoContentId));
            if (photoContentId != null) {
                helper.addInline(photoContentId, new ByteArrayResource(thumbnail), "image/jpeg");
            }
            sender.send(mimeMessage);
        } catch (MessagingException e) {
            throw new MailPreparationException("通知メールを作成できませんでした", e);
        }
    }

    private static String orUnregistered(String value) {
        return value == null || value.isBlank() ? "未登録" : value;
    }

    private static String joinColorNames(List<ColorOption> colors) {
        if (colors == null) {
            return "";
        }
        return colors.stream()
                .filter(Objects::nonNull)
                .map(ColorOption::getName)
                .filter(name -> name != null && !name.isBlank())
                .collect(Collectors.joining("、"));
    }

    private static void validateAddress(String address) {
        try {
            if (address.contains("\r") || address.contains("\n")) {
                throw new IllegalArgumentException("メールアドレスが不正です");
            }
            new InternetAddress(address, true).validate();
        } catch (AddressException e) {
            throw new IllegalArgumentException("メールアドレスが不正です");
        }
    }
}
