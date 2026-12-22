package com.sabapuro.lostfound.lossreport;

import org.springframework.context.annotation.Configuration;
import org.springframework.format.FormatterRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.sabapuro.lostfound.dto.ReportStatus;

@Configuration
public class LossReportWebConfig implements WebMvcConfigurer {
    @Override
    public void addFormatters(FormatterRegistry registry) {
        registry.addConverter(String.class, ReportStatus.class, ReportStatus::fromValue);
    }
}
