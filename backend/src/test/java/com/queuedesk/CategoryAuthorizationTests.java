package com.queuedesk;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.queuedesk.domain.QueueService;
import java.util.List;
import org.springframework.mock.web.MockHttpSession;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest(properties = "app.operator-secret=category-test-operator")
class CategoryAuthorizationTests {
    @MockitoBean
    QueueService queue;

    @Test
    void operatorWithValidCsrfCannotManageCategories(@Autowired WebApplicationContext context,
                                                    @Autowired FilterChainProxy security) throws Exception {
        MockMvc api = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        var csrf = api.perform(get("/api/auth/csrf")).andExpect(status().isOk()).andReturn().getResponse();
        var cookie = csrf.getCookie("XSRF-TOKEN");
        String token = JsonPath.read(csrf.getContentAsString(), "$.token");
        String header = JsonPath.read(csrf.getContentAsString(), "$.headerName");
        var login = api.perform(post("/api/auth/operator/login").cookie(cookie).header(header, token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"secret\":\"category-test-operator\"}"))
                .andExpect(status().isOk()).andReturn();
        var session = (MockHttpSession) login.getRequest().getSession();
        for (var request : List.of(
                post("/api/admin/categories").content("{\"name\":\"Reports\"}"),
                delete("/api/admin/categories/2"),
                delete("/api/admin/counters/2"),
                patch("/api/admin/counters/1").content("{\"categoryId\":2}"))) {
            api.perform(request.session(session).cookie(cookie).header(header, token)
                    .contentType(MediaType.APPLICATION_JSON)).andExpect(status().isForbidden());
        }
        verifyNoInteractions(queue);
    }
}
