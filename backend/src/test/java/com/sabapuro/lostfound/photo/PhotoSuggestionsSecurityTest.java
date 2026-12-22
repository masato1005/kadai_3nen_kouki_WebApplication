package com.sabapuro.lostfound.photo;

import com.sabapuro.lostfound.common.Image.UploadImageProcessor;
import com.sabapuro.lostfound.login.AdminUserDetailsService;
import com.sabapuro.lostfound.login.NormalUserDetailsService;
import com.sabapuro.lostfound.login.SecurityConfig;
import com.sabapuro.lostfound.login.SecurityJsonResponse;
import com.sabapuro.lostfound.options.ItemMasterRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PhotoSuggestionsController.class)
@Import({SecurityConfig.class, SecurityJsonResponse.class})
class PhotoSuggestionsSecurityTest {
    private static final String PATH = "/api/admin/found-items/photo-suggestions";
    @Autowired MockMvc mvc;
    @MockitoBean GeminiPhotoSuggestions model;
    @MockitoBean ItemMasterRepository masters;
    @MockitoBean UploadImageProcessor images;
    @MockitoBean NormalUserDetailsService students;
    @MockitoBean AdminUserDetailsService admins;

    @Test
    void requiresAdminSessionAndCsrfBeforeProcessingImage() throws Exception {
        mvc.perform(multipart(PATH).file("image", new byte[]{1}).with(csrf())).andExpect(status().isUnauthorized());
        mvc.perform(multipart(PATH).file("image", new byte[]{1}).with(user("student").roles("STUDENT")).with(csrf()))
                .andExpect(status().isForbidden());
        mvc.perform(multipart(PATH).file("image", new byte[]{1}).with(user("admin").roles("ADMIN")))
                .andExpect(status().isForbidden());
        verifyNoInteractions(model, masters, images);
        mvc.perform(multipart(PATH).file("image", new byte[]{1}).with(user("admin").roles("ADMIN")).with(csrf()))
                .andExpect(status().isServiceUnavailable());
    }
}
