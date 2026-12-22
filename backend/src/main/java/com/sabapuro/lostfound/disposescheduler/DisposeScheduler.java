package com.sabapuro.lostfound.disposescheduler;

import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.sabapuro.lostfound.managelostitem.ManageLostItemService;

@Component 
public class DisposeScheduler {
    private static final String TIME_ZONE = "Asia/Tokyo";
    private final ManageLostItemService service;

    public DisposeScheduler(ManageLostItemService service){
        this.service = service;
    }

    @Scheduled(cron = "0 0 0 * * *", zone = TIME_ZONE)
    public void markDisposalCandidates(){
        service.checkAndMarkDisposable(LocalDate.now(ZoneId.of(TIME_ZONE)));
    }
}
