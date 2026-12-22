package com.sabapuro.lostfound;

import org.openapitools.configuration.EnumConverterConfiguration;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@Import(EnumConverterConfiguration.class)
public class LostfoundApplication {

	public static void main(String[] args) {
		SpringApplication.run(LostfoundApplication.class, args);
	}

}
