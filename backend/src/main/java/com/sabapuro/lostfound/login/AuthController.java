package com.sabapuro.lostfound.login;

import java.io.IOException;
import java.util.Map;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.sabapuro.lostfound.dto.AdminLoginRequest;
import com.sabapuro.lostfound.dto.AdminLoginResponse;
import com.sabapuro.lostfound.dto.StudentLoginRequest;
import com.sabapuro.lostfound.login.NormalUserDetailsService.StudentPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthenticationManager studentManager;
    private final AuthenticationManager adminManager;
    private final SessionAuthenticationStrategy sessionStrategy;
    private final SecurityContextRepository contextRepository;
    private final SecurityJsonResponse json;
    private final String adminId;

    public AuthController(@Qualifier("studentAuthenticationManager") AuthenticationManager studentManager,
            @Qualifier("adminAuthenticationManager") AuthenticationManager adminManager,
            SessionAuthenticationStrategy sessionStrategy, SecurityContextRepository contextRepository,
            SecurityJsonResponse json, @Value("${app.security.admin-id:1}") String adminId) {
        this.studentManager = studentManager;
        this.adminManager = adminManager;
        this.sessionStrategy = sessionStrategy;
        this.contextRepository = contextRepository;
        this.json = json;
        this.adminId = adminId;
    }

    @GetMapping("/csrf")
    public ResponseEntity<Map<String, String>> csrf(CsrfToken token) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("token", token.getToken(), "headerName", token.getHeaderName()));
    }

    @PostMapping(value = "/students/login", consumes = "application/json")
    public Map<String, String> studentLogin(@Valid @RequestBody StudentLoginRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        var authentication = studentManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(body.getStudentId(), body.getPassword()));
        establishSession(authentication, request, response);
        var principal = (StudentPrincipal) authentication.getPrincipal();
        return Map.of("studentId", principal.getUsername(), "name", principal.getName(), "role", "STUDENT");
    }

    @PostMapping(value = "/admin/login", consumes = "application/json")
    public ResponseEntity<AdminLoginResponse> adminLogin(@Valid @RequestBody AdminLoginRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        // Only the PIN comes from the browser; the shared account ID is server configuration.
        var authentication = adminManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(adminId, body.getPin()));
        establishSession(authentication, request, response);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AdminLoginResponse(AdminLoginResponse.RoleEnum.ADMIN));
    }

    private void establishSession(Authentication authentication, HttpServletRequest request,
            HttpServletResponse response) {
        sessionStrategy.onAuthentication(authentication, request, response);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);
    }

    @ExceptionHandler(InternalAuthenticationServiceException.class)
    public void authenticationServiceFailure(HttpServletResponse response) throws IOException {
        json.error(response, 500, "AUTHENTICATION_UNAVAILABLE", "認証処理を実行できません");
    }

    @ExceptionHandler(AuthenticationException.class)
    public void authenticationFailure(HttpServletResponse response) throws IOException {
        json.error(response, 401, "INVALID_CREDENTIALS", "認証情報が正しくありません");
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    public void invalidRequest(HttpServletResponse response) throws IOException {
        json.error(response, 400, "INVALID_REQUEST", "入力内容が正しくありません");
    }
}
