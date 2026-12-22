```{=html}
<% const home = templateParams?.home, heading = home ? "h3" : "h2"; %>
<div class="writing-entries list">
<% for (const item of items.slice(0, templateParams?.limit)) { %>
<% const path = item.path.replace(/index\.(qmd|html)$/, ""); %>
<article class="writing-entry research-entry">
<div class="entry-meta">
  <span><strong><%- item.kind %></strong> · <%- item.date %><% if (item.revised) { %> · Updated <%- item.revised %><% } %></span>
  <% if (item.paper) { %><a href="<%- path + item.paper %>" aria-label="PDF of <%- item.title %>">PDF</a><% } %>
</div>
<<%= heading %> class="listing-title"><a href="<%- path %>"><%- item.title %></a></<%= heading %>>
<p><%- item.description %></p>
<% if (!home && item.detail) { %><p><%- item.detail %></p><% } %>
<p class="entry-topics"><%- item.categories.join(' · ') %></p>
</article>
<% } %>
</div>
```
