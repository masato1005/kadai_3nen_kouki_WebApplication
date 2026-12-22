package com.sabapuro.lostfound.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Properties;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;

import com.sabapuro.lostfound.managelostitem.SimilarData;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;

class NotificationMailServiceTest {
    private final JavaMailSender sender = mock(JavaMailSender.class);
    private final NotificationMailService service =
            new NotificationMailService(sender, "notices@example.edu", "password", "example.edu");

    @Test
    void embedsPublicItemPhotoWithMatchingContentId() throws Exception {
        var jpeg = new ByteArrayOutputStream();
        assertThat(ImageIO.write(new BufferedImage(4, 3, BufferedImage.TYPE_INT_RGB), "jpeg", jpeg)).isTrue();

        MimeMultipart related = send(true, jpeg.toByteArray());

        assertThat(related.getCount()).isEqualTo(2);
        var photo = related.getBodyPart(1);
        assertThat(photo.isMimeType("image/jpeg")).isTrue();
        assertThat(photo.getHeader("Content-ID")).hasSize(1);
        String contentId = photo.getHeader("Content-ID")[0];
        assertThat(contentId).startsWith("<").endsWith("@example.edu>");
        try (var content = photo.getInputStream()) {
            assertThat(content.readAllBytes()).isEqualTo(jpeg.toByteArray());
        }
        assertThat(html(related)).contains("src=\"cid:" + contentId.substring(1, contentId.length() - 1) + "\"");
    }

    @Test
    void excludesPhotoForPrivateItemEvenWhenImageBytesArePresent() throws Exception {
        MimeMultipart related = send(false, new byte[] {1, 2, 3});

        assertThat(related.getCount()).isEqualTo(1);
        assertThat(html(related)).contains("学生厚生の窓口").doesNotContain("cid:");
    }

    @Test
    void sendsPublicNotificationWhenThumbnailIsUnavailable() throws Exception {
        MimeMultipart related = send(true, null);

        assertThat(related.getCount()).isEqualTo(1);
        assertThat(html(related)).contains("類似物").doesNotContain("cid:");
    }

    private MimeMultipart send(boolean isPublic, byte[] thumbnail) throws Exception {
        var message = new MimeMessage(Session.getInstance(new Properties()));
        when(sender.createMimeMessage()).thenReturn(message);
        var data = new SimilarData();
        data.setStudentId("student123");

        service.sendSimilarItem(data, isPublic, thumbnail);

        verify(sender).send(message);
        message.saveChanges();
        var mixed = (MimeMultipart) message.getContent();
        return (MimeMultipart) mixed.getBodyPart(0).getContent();
    }

    private String html(MimeMultipart related) throws Exception {
        var alternative = (MimeMultipart) related.getBodyPart(0).getContent();
        assertThat(alternative.getBodyPart(0).isMimeType("text/plain")).isTrue();
        return (String) alternative.getBodyPart(1).getContent();
    }
}
