
package com.sabapuro.lostfound.managelostitem;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import com.sabapuro.lostfound.common.Image.ImageStorageService;
import com.sabapuro.lostfound.common.InvalidRequestException;
import com.sabapuro.lostfound.dto.DisposalCandidatesResponse;
import com.sabapuro.lostfound.mail.NotificationMailService;
import com.sabapuro.lostfound.options.ItemMasterRepository;

class FoundItemDisposalCandidatesTest {

    private final ManageLostItemRepository repository =
            mock(ManageLostItemRepository.class);

    private ManageLostItemService service;

    @BeforeEach
    void setUp() {
        service = new ManageLostItemService(
                repository,
                mock(ImageStorageService.class),
                mock(PlatformTransactionManager.class),
                mock(NotificationMailService.class),
                mock(ItemMasterRepository.class)
        );
    }

    // 許可されていないsortが指定された場合
    @Test
    void rejectsInvalidSort() {
        assertThatThrownBy(() -> service.getDisposalCandidates("invalid"))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("並び替えで不正なリクエストが選択されています");
        verifyNoInteractions(repository);
    }

    // itemNoDescが指定された場合
    @Test
    void acceptsItemNoDesc() {
        var response = mock(DisposalCandidatesResponse.class);

        when(repository.getDisposalCandidates("itemNoDesc"))
                .thenReturn(response);
        var actual = service.getDisposalCandidates("itemNoDesc");
        org.assertj.core.api.Assertions.assertThat(actual).isSameAs(response);
        verify(repository).getDisposalCandidates("itemNoDesc");
    }

    // itemNoAscが指定された場合
    @Test
    void acceptsItemNoAsc() {
        var response = mock(DisposalCandidatesResponse.class);
        when(repository.getDisposalCandidates("itemNoAsc"))
                .thenReturn(response);
        var actual = service.getDisposalCandidates("itemNoAsc");
        org.assertj.core.api.Assertions.assertThat(actual).isSameAs(response);
        verify(repository).getDisposalCandidates("itemNoAsc");
    }
}
