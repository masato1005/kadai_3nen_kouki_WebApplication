package com.sabapuro.lostfound.login;

import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.sabapuro.lostfound.api.OptionsApi;

@Configuration
public class SecurityConfig {
        @Bean
        public PasswordEncoder passwordEncoder() {
                return new BCryptPasswordEncoder();
        }

        @Bean("studentAuthenticationManager")
        @Primary
        public AuthenticationManager studentAuthenticationManager(NormalUserDetailsService service,
                        PasswordEncoder encoder) {
                var provider = new DaoAuthenticationProvider(service);
                provider.setPasswordEncoder(encoder);
                return new ProviderManager(provider);
        }

        @Bean("adminAuthenticationManager")
        public AuthenticationManager adminAuthenticationManager(AdminUserDetailsService service,
                        PasswordEncoder encoder) {
                var provider = new DaoAuthenticationProvider(service);
                provider.setPasswordEncoder(encoder);
                return new ProviderManager(provider);
        }

        @Bean
        public SecurityContextRepository securityContextRepository() {
                var repository = new HttpSessionSecurityContextRepository();
                repository.setDisableUrlRewriting(true);
                return repository;
        }

        @Bean
        public CsrfTokenRepository csrfTokenRepository() {
                return new HttpSessionCsrfTokenRepository();
        }

        // JSON login controllers must run both strategies explicitly.
        @Bean
        public SessionAuthenticationStrategy loginSessionAuthenticationStrategy(CsrfTokenRepository repository) {
                return new CompositeSessionAuthenticationStrategy(List.of(
                                new ChangeSessionIdAuthenticationStrategy(),
                                new CsrfAuthenticationStrategy(repository)));
        }

        @Bean
        public CorsConfigurationSource corsConfigurationSource(
                        @Value("${app.security.allowed-origins:}") String origins) {
                var allowedOrigins = Arrays.stream(origins.split(",")).map(String::trim)
                                .filter(origin -> !origin.isEmpty()).toList();
                if (allowedOrigins.stream().anyMatch(origin -> origin.contains("*"))) {
                        throw new IllegalArgumentException("CORS origins must be explicit origins without wildcards");
                }
                var configuration = new CorsConfiguration();
                configuration.setAllowedOrigins(allowedOrigins);
                configuration.setAllowCredentials(true);
                configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
                configuration.setAllowedHeaders(List.of("Content-Type", "Accept", "X-CSRF-TOKEN"));
                var source = new UrlBasedCorsConfigurationSource();
                source.registerCorsConfiguration("/api/**", configuration);
                return source;
        }

        @Bean
        public SecurityFilterChain apiSecurity(HttpSecurity http, SecurityContextRepository contextRepository,
                        CsrfTokenRepository csrfRepository, CorsConfigurationSource corsConfigurationSource,
                        SecurityJsonResponse json) throws Exception {
                var itemOptionsRequest = PathPatternRequestMatcher.withDefaults()
                                .matcher(HttpMethod.GET, OptionsApi.PATH_GET_ITEM_OPTIONS);
                var paths = PathPatternRequestMatcher.withDefaults();
                var lossReportActions = new OrRequestMatcher(
                                paths.matcher(HttpMethod.PATCH, "/api/loss-reports/{reportId}/close"),
                                paths.matcher(HttpMethod.DELETE, "/api/loss-reports/{reportId}/similar-items/{itemId}"));

                // No securityMatcher: unmatched URLs also pass through Spring Security.
                http.authorizeHttpRequests(auth -> auth
                                .requestMatchers(HttpMethod.GET, "/api/auth/csrf").permitAll()
                                .requestMatchers(HttpMethod.POST, "/api/auth/students/login", "/api/auth/admin/login")
                                .permitAll()
                                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                                .requestMatchers("/api/students/**", "/api/bookmarks", "/api/bookmarks/**",
                                                "/api/loss-reports", "/api/loss-reports/**", "/api/closure-reasons")
                                .hasRole("STUDENT")
                                .requestMatchers(itemOptionsRequest).hasAnyRole("STUDENT", "ADMIN")
                                .requestMatchers(HttpMethod.GET, "/api/found-items",
                                                "/api/found-items/**", "/api/images/**")
                                .hasAnyRole("STUDENT", "ADMIN")
                                .requestMatchers(HttpMethod.POST, "/api/auth/logout").authenticated()
                                .anyRequest().denyAll())
                                .formLogin(AbstractHttpConfigurer::disable)
                                .httpBasic(AbstractHttpConfigurer::disable)
                                .requestCache(AbstractHttpConfigurer::disable)
                                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                                .csrf(csrf -> csrf.csrfTokenRepository(csrfRepository))
                                .securityContext(context -> context.securityContextRepository(contextRepository))
                                .sessionManagement(session -> session
                                                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED))
                                .exceptionHandling(errors -> errors
                                                .authenticationEntryPoint((request, response, exception) -> json
                                                                .error(response, 401, "UNAUTHENTICATED", "ログインが必要です"))
                                                .accessDeniedHandler((request, response, exception) -> {
                                                        // CSRF runs before authorization and anonymous authentication.
                                                        if (exception instanceof CsrfException
                                                                        && lossReportActions.matches(request)) {
                                                                var authentication = SecurityContextHolder.getContext()
                                                                                .getAuthentication();
                                                                if (authentication == null
                                                                                || authentication instanceof AnonymousAuthenticationToken) {
                                                                        json.error(response, 401, "UNAUTHENTICATED",
                                                                                        "ログインが必要です");
                                                                        return;
                                                                }
                                                        }
                                                        String message = itemOptionsRequest.matches(request)
                                                                        ? "選択肢を取得する権限がありません"
                                                                        : "権限がないか、CSRFトークンが無効です";
                                                        json.error(response, 403, "FORBIDDEN", message);
                                                }))
                                .logout(logout -> logout.logoutUrl("/api/auth/logout")
                                                .invalidateHttpSession(true).clearAuthentication(true)
                                                .deleteCookies("JSESSIONID")
                                                .logoutSuccessHandler((request, response, authentication) -> {
                                                        // LogoutFilter runs before URL authorization; check
                                                        // authentication here too.
                                                        if (authentication == null
                                                                        || authentication instanceof AnonymousAuthenticationToken) {
                                                                json.error(response, 401, "UNAUTHENTICATED",
                                                                                "ログインが必要です");
                                                        } else {
                                                                response.setStatus(204);
                                                        }
                                                }));
                return http.build();
        }
}
