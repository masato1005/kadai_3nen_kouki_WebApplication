package com.sabapuro.lostfound.login;

import java.io.IOException;
import com.sabapuro.lostfound.dto.ErrorResponse;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.ObjectMapper;

@Component
public class SecurityJsonResponse {
    private final ObjectMapper mapper;

    public SecurityJsonResponse(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public void error(HttpServletResponse response, int status, String code, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-store");
        response.getWriter().write(mapper.writeValueAsString(new ErrorResponse(code, message)));
    }
}
