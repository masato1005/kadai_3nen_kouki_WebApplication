package com.sabapuro.lostfound.photo;

import com.sabapuro.lostfound.common.Image.UploadImageProcessor;
import com.sabapuro.lostfound.dto.*;
import com.sabapuro.lostfound.options.ItemMasterRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import tools.jackson.databind.json.JsonMapper;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class PhotoSuggestionsTest {
    private final JsonMapper json = JsonMapper.builder().build();
    private final OptionsResponse options = new OptionsResponse(List.of(new CategoryOption(1, "電子機器")),
            List.of(new SubcategoryOption(11, "マウス", 1), new SubcategoryOption(22, "本", 2)),
            List.of(new ColorOption(3, "赤"), new ColorOption(1, "黒")), List.of(), List.of());

    @Test
    void fullFrameAndCurrentMasterReachModelOnce() throws Exception {
        var input = new BufferedImage(3200, 400, BufferedImage.TYPE_INT_RGB);
        var graphics = input.createGraphics();
        graphics.setColor(java.awt.Color.RED);
        graphics.fillRect(0, 0, 100, 400);
        graphics.dispose();
        var original = new ByteArrayOutputStream();
        ImageIO.write(input, "png", original);
        var upload = new MockMultipartFile("image", "wide.png", "image/png", original.toByteArray());
        var calls = new AtomicInteger();
        var captured = new AtomicReference<String>();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/model", exchange -> {
            calls.incrementAndGet();
            captured.set(new String(exchange.getRequestBody().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
            String body = """
                    {"candidates":[{"finishReason":"STOP","content":{"parts":[{"text":"{\\"categoryId\\":1,\\"subcategoryId\\":11,\\"colorIds\\":[3]}"}]}}]}
                    """;
            var bytes = body.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
        try {
            var gemini = new GeminiPhotoSuggestions(json, "local-fixture", URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/model"));
            var masters = mock(ItemMasterRepository.class);
            when(masters.getOptions()).thenReturn(options);
            var processor = org.springframework.beans.BeanUtils.instantiateClass(
                    UploadImageProcessor.class.getDeclaredConstructor(String.class), "magick");
            var response = new PhotoSuggestionsController(gemini, masters, processor).suggestFromPhoto(upload);
            assertThat(response.getStatusCode().value()).isEqualTo(200);
            assertThat(response.getBody()).isEqualTo(new PhotoSuggestions(List.of(3)).categoryId(1).subcategoryId(11));
            assertThat(calls.get()).isOne();
            var requestJson = json.readTree(captured.get());
            var properties = requestJson.path("generationConfig").path("responseSchema").path("properties");
            assertThat(properties.propertyNames()).containsExactlyInAnyOrder("categoryId", "subcategoryId", "colorIds");
            var parts = requestJson.path("contents").path(0).path("parts");
            assertThat(parts.path(0).path("text").asString()).contains("電子機器", "マウス").doesNotContain("buildingId");
            var jpeg = Base64.getDecoder().decode(parts.path(1).path("inlineData").path("data").asString());
            var image = ImageIO.read(new ByteArrayInputStream(jpeg));
            assertThat(image.getWidth()).isEqualTo(1600);
            assertThat(image.getHeight()).isEqualTo(200);
            assertThat(new java.awt.Color(image.getRGB(5, 50)).getRed()).isGreaterThan(240);
        } finally { server.stop(0); }
    }

    @Test
    void validatesFieldsIndependentlyAndKeepsOnlyMasterIds() {
        var result = GeminiPhotoSuggestions.validate(json.readTree("""
                {"categoryId":1,"subcategoryId":22,"colorIds":[3,99,3]}
                """), options);
        assertThat(result).isEqualTo(new PhotoSuggestions(List.of(3)).categoryId(1));
        var invalid = GeminiPhotoSuggestions.validate(json.readTree("""
                {"categoryId":"1","subcategoryId":11,"colorIds":[3,3,3,3]}
                """), options);
        assertThat(invalid).isEqualTo(new PhotoSuggestions(List.of()));
    }

    @Test
    void colorOrderDoesNotDependOnModelOrder() {
        var first = GeminiPhotoSuggestions.validate(json.readTree("""
                {"categoryId":1,"subcategoryId":null,"colorIds":[3,1,3]}
                """), options);
        var second = GeminiPhotoSuggestions.validate(json.readTree("""
                {"categoryId":1,"subcategoryId":null,"colorIds":[1,3]}
                """), options);
        assertThat(first).isEqualTo(second);
        assertThat(first.getColorIds()).containsExactly(1, 3);
        assertThat(first.getSubcategoryId()).isNull();
    }

    @Test
    void missingKeySkipsMasterAndImageProcessing() {
        var masters = mock(ItemMasterRepository.class);
        var images = mock(UploadImageProcessor.class);
        var controller = new PhotoSuggestionsController(new GeminiPhotoSuggestions(json, ""), masters, images);
        assertThat(controller.suggestFromPhoto(null).getStatusCode().value()).isEqualTo(503);
        verifyNoInteractions(masters, images);
    }
}
